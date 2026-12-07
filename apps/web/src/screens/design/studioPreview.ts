// spec/review/index.md, "Story: Share a prototype with a client"; spec/review/index.md, "Story: Comment and approve as a client"
import { useSyncExternalStore } from "react"
import type { StudioFileMap } from "./studioFiles.ts"

export type StudioConsoleLevel = "warn" | "error" | "network"

export interface StudioConsoleEntry {
  readonly id: string
  readonly level: StudioConsoleLevel
  readonly message: string
  readonly timestamp: number
}

export interface StudioSelectedElement {
  readonly tagName: string
  readonly id: string
  readonly className: string
  readonly selector: string
  readonly textSnippet: string
}

export type StudioPreviewMessage =
  | { readonly type: "SLOP_STUDIO_READY"; readonly sessionId: string }
  | {
      readonly type: "SLOP_STUDIO_CONSOLE"
      readonly sessionId: string
      readonly level: StudioConsoleLevel
      readonly message: string
      readonly timestamp: number
    }
  | {
      readonly type: "SLOP_STUDIO_ELEMENT_SELECTED"
      readonly sessionId: string
      readonly element: StudioSelectedElement
    }
  | { readonly type: "SLOP_STUDIO_INSPECTOR_CANCELLED"; readonly sessionId: string }

export interface StudioBridgeSnapshot {
  readonly ready: boolean
  readonly inspectorActive: boolean
  readonly selectedElement: StudioSelectedElement | undefined
  readonly logs: ReadonlyArray<StudioConsoleEntry>
}

export const MAX_STUDIO_CONSOLE_ENTRIES = 100
const CONSOLE_DEDUP_WINDOW_MS = 1_500

function isConsoleLevel(value: unknown): value is StudioConsoleLevel {
  return value === "warn" || value === "error" || value === "network"
}

export function parseStudioPreviewMessage(
  data: unknown,
  expectedSessionId: string,
): StudioPreviewMessage | undefined {
  if (typeof data !== "object" || data === null) return undefined
  const record = data as Record<string, unknown>
  if (record.sessionId !== expectedSessionId) return undefined
  const type = record.type

  if (type === "SLOP_STUDIO_READY") {
    return { type, sessionId: expectedSessionId }
  }
  if (type === "SLOP_STUDIO_INSPECTOR_CANCELLED") {
    return { type, sessionId: expectedSessionId }
  }
  if (type === "SLOP_STUDIO_CONSOLE" && isConsoleLevel(record.level) && typeof record.message === "string") {
    const message = record.message.trim().slice(0, 1200)
    if (!message) return undefined
    const timestamp =
      typeof record.timestamp === "number" && Number.isFinite(record.timestamp) ? record.timestamp : Date.now()
    return { type, sessionId: expectedSessionId, level: record.level, message, timestamp }
  }
  if (type === "SLOP_STUDIO_ELEMENT_SELECTED" && typeof record.element === "object" && record.element !== null) {
    const el = record.element as Record<string, unknown>
    if (typeof el.tagName !== "string" || typeof el.selector !== "string") return undefined
    return {
      type,
      sessionId: expectedSessionId,
      element: {
        tagName: el.tagName.slice(0, 48),
        id: typeof el.id === "string" ? el.id.slice(0, 80) : "",
        className: typeof el.className === "string" ? el.className.slice(0, 160) : "",
        selector: el.selector.slice(0, 200),
        textSnippet: typeof el.textSnippet === "string" ? el.textSnippet.slice(0, 160) : "",
      },
    }
  }
  return undefined
}

function escapeInlineScript(source: string): string {
  return source.replace(/<\/script/gi, "<\\/script")
}

function escapeInlineStyle(source: string): string {
  return source.replace(/<\/style/gi, "<\\/style")
}

function buildBridgeScript(sessionId: string, inspectorEnabled: boolean): string {
  const sid = JSON.stringify(sessionId)
  const initialInspect = inspectorEnabled ? "true" : "false"
  return [
    "(function(){",
    `const sid=${sid};`,
    "const w=globalThis;const d=w.document;",
    `let inspect=${initialInspect};let box=null;let tip=null;let inHook=false;`,
    "function post(msg){if(w.parent&&w.parent!==w){w.parent.postMessage(Object.assign({sessionId:sid},msg),'*');}}",
    "function ser(v,seen,depth){",
    "if(v===null)return 'null';if(v===undefined)return 'undefined';",
    "const t=typeof v;if(t==='string')return v;if(t==='number'||t==='boolean')return String(v);",
    "if(t==='bigint')return v.toString()+'n';if(t==='symbol')return v.toString();",
    "if(t==='function')return v.name?'[Function '+v.name+']':'[Function]';",
    "if(v instanceof Error)return v.message?v.name+': '+v.message:v.name;",
    "if(t!=='object')return String(v);if(seen.has(v))return '[Circular]';if(depth>=3)return Array.isArray(v)?'[Array]':'[Object]';",
    "seen.add(v);try{if(Array.isArray(v)){return '['+v.slice(0,16).map(function(x){return ser(x,seen,depth+1);}).join(', ')+']';}",
    "return '{'+Object.keys(v).slice(0,16).map(function(k){try{return k+': '+ser(v[k],seen,depth+1);}catch{return k+': [Unreadable]';}}).join(', ')+'}';",
    "}catch{return '[Object]';}finally{seen.delete(v);}}",
    "function fmt(args){return Array.prototype.slice.call(args,0,10).map(function(a){return ser(a,new WeakSet(),0).slice(0,500);}).join(' ').trim().slice(0,1200);}",
    "function emitLog(level,msg){if(msg)post({type:'SLOP_STUDIO_CONSOLE',level:level,message:msg,timestamp:Date.now()});}",
    "const con=w['console'];",
    "if(con){['warn','error'].forEach(function(lv){const orig=con[lv];if(typeof orig!=='function')return;try{con[lv]=function(){const a=arguments;if(!inHook){inHook=true;try{emitLog(lv,fmt(a));}finally{inHook=false;}}return orig.apply(this,a);};}catch{}});}",
    "w.addEventListener('error',function(ev){emitLog('error',ev.message||'Runtime error');});",
    "w.addEventListener('unhandledrejection',function(ev){emitLog('error',ser(ev.reason,new WeakSet(),0));});",
    "if(typeof w.fetch==='function'){const origFetch=w.fetch.bind(w);try{w.fetch=function(input,init){const url=typeof input==='string'?input:input&&input.url?String(input.url):'request';return origFetch(input,init).then(function(res){if(res&&res.status>=400)emitLog('network',url+' -> '+res.status);return res;},function(err){emitLog('network',url+' failed: '+ser(err,new WeakSet(),0));throw err;});};}catch{}}",
    "function sel(el){const out=[];let cur=el;let n=0;while(cur&&cur.nodeType===1&&n<3){const tag=String(cur.tagName||'div').toLowerCase();if(cur.id){out.unshift(tag+'#'+String(cur.id).slice(0,40));break;}const cls=typeof cur.className==='string'?cur.className.trim().split(/\\s+/).filter(Boolean).slice(0,2):[];out.unshift(cls.length?tag+'.'+cls.join('.'):tag);cur=cur.parentElement;n+=1;}return out.join(' > ')||'div';}",
    "function ensureUi(){if(!d||!d.documentElement)return;if(!box){box=d.createElement('div');box.style.cssText='position:fixed;pointer-events:none;z-index:2147483646;border:1.5px solid #18181b;background:rgba(24,24,27,0.08);border-radius:3px;display:none;';d.documentElement.appendChild(box);}if(!tip){tip=d.createElement('div');tip.style.cssText='position:fixed;pointer-events:none;z-index:2147483647;background:#18181b;color:#fafafa;font:500 11px/1.3 ui-monospace,monospace;padding:2px 6px;border-radius:4px;display:none;';d.documentElement.appendChild(tip);}}",
    "function hideUi(){if(box)box.style.display='none';if(tip)tip.style.display='none';}",
    "function onMove(ev){if(!inspect)return;const t=ev.target;if(!t||t.nodeType!==1||t===box||t===tip)return;ensureUi();const r=t.getBoundingClientRect();box.style.display='block';box.style.left=r.left+'px';box.style.top=r.top+'px';box.style.width=r.width+'px';box.style.height=r.height+'px';tip.textContent=sel(t);tip.style.display='block';tip.style.left=Math.max(4,r.left)+'px';tip.style.top=Math.max(4,r.top>=24?r.top-22:r.bottom+4)+'px';}",
    "function onClick(ev){if(!inspect)return;const t=ev.target;if(!t||t.nodeType!==1||t===box||t===tip)return;ev.preventDefault();ev.stopPropagation();setInspect(false);post({type:'SLOP_STUDIO_ELEMENT_SELECTED',element:{tagName:String(t.tagName||'div').toLowerCase(),id:String(t.id||'').slice(0,80),className:typeof t.className==='string'?t.className.slice(0,160):'',selector:sel(t),textSnippet:String(t.innerText||t.textContent||'').replace(/\\s+/g,' ').trim().slice(0,160)}});}",
    "function onKey(ev){if(!inspect||ev.key!=='Escape')return;ev.preventDefault();setInspect(false);post({type:'SLOP_STUDIO_INSPECTOR_CANCELLED'});}",
    "function setInspect(on){inspect=Boolean(on);if(!d||!d.documentElement)return;d.documentElement.style.cursor=inspect?'crosshair':'';if(!inspect)hideUi();}",
    "w.addEventListener('mousemove',onMove,true);w.addEventListener('click',onClick,true);w.addEventListener('keydown',onKey,true);",
    "w.addEventListener('message',function(ev){if(ev.source!==w.parent||!ev.data||ev.data.sessionId!==sid)return;if(ev.data.type==='SLOP_STUDIO_INSPECTOR_MODE')setInspect(ev.data.enabled);});",
    "if(inspect)setInspect(true);",
    "post({type:'SLOP_STUDIO_READY'});",
    "})();",
  ].join("")
}

export function buildPreviewSrcDoc(
  files: StudioFileMap,
  options: { readonly sessionId: string; readonly inspectorEnabled: boolean },
): string {
  const htmlFile = files["index.html"] ?? "<!doctype html><html><head></head><body></body></html>"
  const cssEntries = Object.entries(files)
    .filter(([filePath]) => filePath.endsWith(".css"))
    .sort(([a], [b]) => a.localeCompare(b))
  const jsEntries = Object.entries(files)
    .filter(([filePath]) => filePath.endsWith(".js"))
    .sort(([a], [b]) => a.localeCompare(b))

  const inlineStyles = cssEntries
    .map(([filePath, content]) => `<style data-studio-file="${filePath}">${escapeInlineStyle(content)}</style>`)
    .join("\n")
  const inlineScripts = jsEntries
    .map(([filePath, content]) => `<script data-studio-file="${filePath}">${escapeInlineScript(content)}</script>`)
    .join("\n")
  const bridgeTag = `<script data-studio-bridge="true">${escapeInlineScript(buildBridgeScript(options.sessionId, options.inspectorEnabled))}</script>`

  let doc = htmlFile
    .replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, "")
    .replace(/<script\b[^>]*src=["'][^"']+["'][^>]*><\/script>/gi, "")

  if (/<\/head>/i.test(doc)) {
    doc = doc.replace(/<\/head>/i, `${bridgeTag}\n${inlineStyles}\n</head>`)
  } else {
    doc = `${bridgeTag}\n${inlineStyles}\n${doc}`
  }

  if (/<\/body>/i.test(doc)) {
    doc = doc.replace(/<\/body>/i, `${inlineScripts}\n</body>`)
  } else {
    doc = `${doc}\n${inlineScripts}`
  }

  return doc
}

export interface StudioBridgeController {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => StudioBridgeSnapshot
  readonly setInspectorActive: (enabled: boolean, frame: HTMLIFrameElement | null) => void
  readonly clearLogs: () => void
  readonly clearSelectedElement: () => void
  readonly resetReady: () => void
}

export function createStudioBridgeController(
  sessionId: string,
  getFrame: () => HTMLIFrameElement | null,
): StudioBridgeController {
  const listeners = new Set<() => void>()
  let logSeq = 0
  let state: StudioBridgeSnapshot = {
    ready: false,
    inspectorActive: false,
    selectedElement: undefined,
    logs: [],
  }

  const emit = (next: StudioBridgeSnapshot) => {
    state = next
    for (const listener of [...listeners]) listener()
  }

  const onMessage = (event: MessageEvent) => {
    const frameWindow = getFrame()?.contentWindow
    if (frameWindow && event.source !== frameWindow) return
    const parsed = parseStudioPreviewMessage(event.data, sessionId)
    if (!parsed) return

    if (parsed.type === "SLOP_STUDIO_READY") {
      emit({ ...state, ready: true })
      return
    }
    if (parsed.type === "SLOP_STUDIO_INSPECTOR_CANCELLED") {
      emit({ ...state, inspectorActive: false })
      return
    }
    if (parsed.type === "SLOP_STUDIO_ELEMENT_SELECTED") {
      emit({ ...state, inspectorActive: false, selectedElement: parsed.element })
      return
    }
    if (parsed.type === "SLOP_STUDIO_CONSOLE") {
      const last = state.logs[state.logs.length - 1]
      if (
        last &&
        last.level === parsed.level &&
        last.message === parsed.message &&
        Math.abs(parsed.timestamp - last.timestamp) <= CONSOLE_DEDUP_WINDOW_MS
      ) {
        return
      }
      logSeq += 1
      const entry: StudioConsoleEntry = {
        id: `log-${logSeq}`,
        level: parsed.level,
        message: parsed.message,
        timestamp: parsed.timestamp,
      }
      const nextLogs = [...state.logs, entry].slice(-MAX_STUDIO_CONSOLE_ENTRIES)
      emit({ ...state, logs: nextLogs })
    }
  }

  const subscribe = (listener: () => void) => {
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.addEventListener("message", onMessage)
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      if (listeners.size === 0 && typeof window !== "undefined") {
        window.removeEventListener("message", onMessage)
      }
    }
  }

  return {
    subscribe,
    getSnapshot: () => state,
    setInspectorActive: (enabled, frame) => {
      emit({ ...state, inspectorActive: enabled })
      frame?.contentWindow?.postMessage(
        { type: "SLOP_STUDIO_INSPECTOR_MODE", sessionId, enabled },
        "*",
      )
    },
    clearLogs: () => {
      if (state.logs.length > 0) emit({ ...state, logs: [] })
    },
    clearSelectedElement: () => {
      if (state.selectedElement !== undefined) emit({ ...state, selectedElement: undefined })
    },
    resetReady: () => {
      emit({ ...state, ready: false })
    },
  }
}

export function useStudioBridge(controller: StudioBridgeController): StudioBridgeSnapshot {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot)
}
