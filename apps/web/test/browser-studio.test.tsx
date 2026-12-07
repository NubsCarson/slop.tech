// spec/review/index.md, "Story: Share a prototype with a client"; spec/review/index.md, "Story: Comment and approve as a client"
// @vitest-environment happy-dom
import vm from "node:vm"
import { assert, it } from "@effect/vitest"
import { ToastProvider } from "@repo/ui"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach } from "vitest"
import { BrowserStudio } from "../src/screens/design/BrowserStudio.tsx"
import {
  buildStudioZip,
  buildUnifiedDiff,
  createInitialStudioFiles,
  normalizeStudioPath,
  searchStudioFiles,
} from "../src/screens/design/studioFiles.ts"
import {
  buildPreviewSrcDoc,
  parseStudioPreviewMessage,
} from "../src/screens/design/studioPreview.ts"

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const cleanups: Array<() => void> = []

afterEach(() => {
  for (const fn of cleanups.splice(0)) fn()
})

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Reflect.set(proto, "value", value, el)
  el.dispatchEvent(new Event("input", { bubbles: true }))
  el.dispatchEvent(new Event("change", { bubbles: true }))
}

it('Pure studio file helpers handle safe paths, full-text search, unified diffs, and valid ZIP export (spec/review/index.md, "Story: Share a prototype with a client")', () => {
  assert.strictEqual(normalizeStudioPath("src/card.js"), "src/card.js")
  assert.strictEqual(normalizeStudioPath("/styles.css"), "styles.css")
  assert.isUndefined(normalizeStudioPath("../escape.js"))
  assert.isUndefined(normalizeStudioPath("dir\\bad.js"))
  assert.isUndefined(normalizeStudioPath("__proto__/x.js"))
  assert.isUndefined(normalizeStudioPath("C:/evil.js"))

  const files = createInitialStudioFiles("Harbor Booking", 2)
  assert.include(files["index.html"], "Harbor Booking")
  assert.include(files["app.js"], "Harbor Booking landing flow")

  const matches = searchStudioFiles(files, "checkpoint")
  assert.isAbove(matches.length, 0)
  assert.strictEqual(matches[0]?.path, "app.js")
  assert.isAbove(matches[0]?.lineNumber ?? 0, 0)

  const diff = buildUnifiedDiff("line one\nline two\n", "line one\nline updated\nline three\n")
  assert.include(diff, "-line two")
  assert.include(diff, "+line updated")
  assert.include(diff, "+line three")
  assert.strictEqual(buildUnifiedDiff("same", "same"), "")

  const zipBytes = buildStudioZip({
    ...files,
    "../traversal.txt": "blocked",
    "__proto__/bad.js": "blocked",
  })
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength)
  assert.strictEqual(view.getUint32(0, true), 0x04034b50)
  assert.strictEqual(view.getUint32(zipBytes.byteLength - 22, true), 0x06054b50)
  assert.strictEqual(view.getUint16(zipBytes.byteLength - 12, true), Object.keys(files).length)
  const decoded = new TextDecoder("latin1").decode(zipBytes)
  assert.include(decoded, "index.html")
  assert.include(decoded, "styles.css")
  assert.notInclude(decoded, "traversal.txt")
})

it('Preview srcDoc bridge captures cyclic console warnings/errors and failed fetch safely with session isolation (spec/review/index.md, "Story: Comment and approve as a client")', async () => {
  const files = createInitialStudioFiles("Harbor Booking", 2)
  const srcDoc = buildPreviewSrcDoc(files, { sessionId: "sess-1", inspectorEnabled: false })
  assert.include(srcDoc, 'data-studio-bridge="true"')
  assert.include(srcDoc, 'data-studio-file="styles.css"')
  assert.include(srcDoc, 'data-studio-file="app.js"')

  const bridgeMatch = /<script data-studio-bridge="true">([\s\S]*?)<\/script>/.exec(srcDoc)
  assert.isDefined(bridgeMatch?.[1])

  const posted: Array<unknown> = []
  const sandbox: Record<string, unknown> = {
    Error,
    TypeError,
    WeakSet,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Math,
    Date,
    document: {
      documentElement: { style: {}, appendChild() {} },
      createElement: () => ({ style: {} }),
    },
    parent: {
      postMessage(msg: unknown) {
        posted.push(msg)
      },
    },
    addEventListener() {},
    fetch: () => Promise.resolve({ status: 503 }),
  }
  sandbox["console"] = { warn() {}, error() {} }
  sandbox.globalThis = sandbox

  vm.runInNewContext(bridgeMatch?.[1] ?? "", sandbox)

  const cyclic: Record<string, unknown> = { tag: "panel" }
  cyclic.self = cyclic
  const hookedConsole = sandbox["console"] as Record<string, (...args: ReadonlyArray<unknown>) => void>
  hookedConsole.warn?.("Warning:", cyclic)
  hookedConsole.error?.(new TypeError("invalid slot"))
  const hookedFetch = sandbox.fetch as (url: string) => Promise<{ readonly status: number }>
  const res = await hookedFetch("/api/berths")
  assert.strictEqual(res.status, 503)

  const parsed = posted
    .map((entry) => parseStudioPreviewMessage(entry, "sess-1"))
    .filter((entry) => entry !== undefined)

  assert.isTrue(parsed.some((m) => m.type === "SLOP_STUDIO_READY"))
  const warnEntry = parsed.find((m) => m.type === "SLOP_STUDIO_CONSOLE" && m.level === "warn")
  assert.isDefined(warnEntry)
  if (warnEntry && warnEntry.type === "SLOP_STUDIO_CONSOLE") {
    assert.include(warnEntry.message, "[Circular]")
  }
  const errEntry = parsed.find((m) => m.type === "SLOP_STUDIO_CONSOLE" && m.level === "error")
  assert.isDefined(errEntry)
  const netEntry = parsed.find((m) => m.type === "SLOP_STUDIO_CONSOLE" && m.level === "network")
  assert.isDefined(netEntry)

  assert.isUndefined(parseStudioPreviewMessage(posted[0], "wrong-session"))
})

it('BrowserStudio supports live editing, file locking, full-text search, diff view, element inspector feedback, and console capture (spec/review/index.md, "Story: Share a prototype with a client"; spec/review/index.md, "Story: Comment and approve as a client")', () => {
  const host = document.createElement("div")
  document.body.appendChild(host)
  const root = createRoot(host)
  const feedbackSent: Array<string> = []

  cleanups.push(() => {
    act(() => root.unmount())
    host.remove()
  })

  act(() => {
    root.render(
      <ToastProvider>
        <BrowserStudio
          projectName="Harbor Booking"
          versionNumber={2}
          canBuild
          busy={false}
          onSendFeedback={(prompt) => feedbackSent.push(prompt)}
        />
      </ToastProvider>,
    )
  })

  const iframe = host.querySelector<HTMLIFrameElement>('iframe[title="Live Studio preview"]')
  assert.isNotNull(iframe)
  assert.strictEqual(iframe?.getAttribute("sandbox"), "allow-scripts allow-forms")

  const editor = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Edit index.html"]')
  assert.isNotNull(editor)
  act(() => {
    if (editor) setInputValue(editor, `${editor.value}\n<p>Added live banner</p>`)
  })
  assert.include(host.textContent ?? "", "1 edited")
  assert.include(iframe?.getAttribute("srcdoc") ?? "", "Added live banner")

  const diffTab = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find((el) => el.textContent === "Diff")
  assert.isDefined(diffTab)
  act(() => diffTab?.click())
  assert.include(host.textContent ?? "", "Added live banner")

  const codeTab = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find((el) => el.textContent === "Code")
  act(() => codeTab?.click())

  const lockBtn = host.querySelector<HTMLButtonElement>('button[aria-label="Lock index.html"]')
  assert.isNotNull(lockBtn)
  act(() => lockBtn?.click())
  const lockedEditor = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Edit index.html"]')
  assert.isTrue(lockedEditor?.readOnly)
  const deleteLockedBtn = host.querySelector<HTMLButtonElement>('button[aria-label="Delete index.html"]')
  assert.isTrue(deleteLockedBtn?.disabled)

  const newFileInput = host.querySelector<HTMLInputElement>('input[aria-label="New file path"]')
  const addBtn = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((el) => el.textContent === "Add")
  act(() => {
    if (newFileInput) setInputValue(newFileInput, "notes.txt")
  })
  act(() => addBtn?.click())
  assert.include(host.textContent ?? "", "notes.txt")

  const searchTab = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find((el) => el.textContent === "Search")
  act(() => searchTab?.click())
  const searchInput = host.querySelector<HTMLInputElement>('input[aria-label="Search across project files"]')
  act(() => {
    if (searchInput) setInputValue(searchInput, "checkpoint")
  })
  assert.include(host.textContent ?? "", "app.js:")

  const srcDoc = iframe?.getAttribute("srcdoc") ?? ""
  const sidMatch = /const sid="([^"]+)"/.exec(srcDoc)
  const sid = sidMatch?.[1] ?? ""
  assert.isAbove(sid.length, 0)

  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "SLOP_STUDIO_READY", sessionId: sid },
        source: iframe?.contentWindow ?? null,
      }),
    )
    window.dispatchEvent(
      new MessageEvent("message", {
        data: {
          type: "SLOP_STUDIO_CONSOLE",
          sessionId: sid,
          level: "error",
          message: "TypeError: cannot read berth",
          timestamp: 1000,
        },
        source: iframe?.contentWindow ?? null,
      }),
    )
    window.dispatchEvent(
      new MessageEvent("message", {
        data: {
          type: "SLOP_STUDIO_ELEMENT_SELECTED",
          sessionId: sid,
          element: {
            tagName: "h1",
            id: "project-heading",
            className: "",
            selector: "h1#project-heading",
            textSnippet: "Harbor Booking",
          },
        },
        source: iframe?.contentWindow ?? null,
      }),
    )
  })

  assert.include(host.textContent ?? "", "TypeError: cannot read berth")
  assert.include(host.textContent ?? "", "h1#project-heading")

  const feedbackInput = host.querySelector<HTMLInputElement>('input[aria-label="Element feedback"]')
  const sendBtn = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((el) => el.textContent === "Send to agent")
  act(() => {
    if (feedbackInput) setInputValue(feedbackInput, "Make the heading larger")
  })
  act(() => sendBtn?.click())
  assert.strictEqual(feedbackSent.length, 1)
  assert.include(feedbackSent[0] ?? "", "h1#project-heading")
  assert.include(feedbackSent[0] ?? "", "Make the heading larger")
})
