// spec/review/index.md, "Story: Share a prototype with a client"; spec/review/index.md, "Story: Comment and approve as a client"

export interface StudioSearchMatch {
  readonly path: string
  readonly lineNumber: number
  readonly lineText: string
}

export type StudioFileMap = Readonly<Record<string, string>>

const RESERVED_SEGMENTS = new Set(["", ".", "..", "__proto__", "constructor", "prototype"])

export function normalizeStudioPath(rawPath: string): string | undefined {
  const trimmed = rawPath.trim()
  if (!trimmed || trimmed.includes("\0") || trimmed.includes("\\")) return undefined
  if (/^[a-zA-Z]:/.test(trimmed)) return undefined
  const stripped = trimmed.replace(/^\/+/, "").replace(/\/+/g, "/")
  const parts = stripped.split("/")
  if (parts.length === 0 || parts.length > 12) return undefined
  for (const part of parts) {
    if (RESERVED_SEGMENTS.has(part)) return undefined
    if (!/^[a-zA-Z0-9._-]+$/.test(part)) return undefined
  }
  return parts.join("/")
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

export function createInitialStudioFiles(projectName: string, versionNumber: number): StudioFileMap {
  const safeName = escapeHtml(projectName || "Prototype")
  const titleText = projectName || "Prototype"
  const ver = String(versionNumber)

  return {
    "index.html": [
      "<!doctype html>",
      '<html lang="en">',
      "  <head>",
      '    <meta charset="utf-8" />',
      '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
      `    <title>${safeName} v${ver}</title>`,
      '    <link rel="stylesheet" href="styles.css" />',
      "  </head>",
      "  <body>",
      '    <main class="shell">',
      '      <header class="hero">',
      `        <span class="pill">Live Studio · v${ver}</span>`,
      `        <h1 id="project-heading">${safeName}</h1>`,
      '        <p class="lead">Edit HTML, CSS, or JavaScript on the left to update this preview instantaneously.</p>',
      "      </header>",
      '      <section class="panel" aria-label="Interactive prototype">',
      '        <div class="toolbar">',
      '          <input id="item-input" type="text" placeholder="Add a milestone or screen..." />',
      '          <button id="add-btn" type="button">Add</button>',
      "        </div>",
      '        <ul id="item-list" class="list"></ul>',
      "      </section>",
      "    </main>",
      '    <script src="app.js"></script>',
      "  </body>",
      "</html>",
    ].join("\n"),
    "styles.css": [
      ":root {",
      "  color-scheme: light dark;",
      "  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;",
      "}",
      "* { box-sizing: border-box; }",
      "body {",
      "  margin: 0;",
      "  padding: 24px;",
      "  background: #fafafa;",
      "  color: #111113;",
      "}",
      ".shell { max-width: 680px; margin: 0 auto; display: grid; gap: 20px; }",
      ".hero { display: grid; gap: 8px; }",
      ".pill {",
      "  width: fit-content;",
      "  font-size: 12px;",
      "  font-weight: 600;",
      "  padding: 3px 10px;",
      "  border-radius: 999px;",
      "  border: 1px solid #d4d4d8;",
      "  background: #ffffff;",
      "}",
      "h1 { margin: 0; font-size: 28px; letter-spacing: -0.02em; }",
      ".lead { margin: 0; color: #52525b; font-size: 14px; line-height: 1.5; }",
      ".panel {",
      "  border: 1px solid #e4e4e7;",
      "  border-radius: 12px;",
      "  background: #ffffff;",
      "  padding: 16px;",
      "  display: grid;",
      "  gap: 12px;",
      "}",
      ".toolbar { display: flex; gap: 8px; }",
      ".toolbar input {",
      "  flex: 1;",
      "  border: 1px solid #d4d4d8;",
      "  border-radius: 8px;",
      "  padding: 8px 10px;",
      "  font-size: 14px;",
      "}",
      ".toolbar button {",
      "  border: 0;",
      "  border-radius: 8px;",
      "  padding: 8px 14px;",
      "  background: #18181b;",
      "  color: #fafafa;",
      "  font-weight: 600;",
      "  cursor: pointer;",
      "}",
      ".list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }",
      ".list li {",
      "  display: flex;",
      "  justify-content: space-between;",
      "  align-items: center;",
      "  padding: 10px 12px;",
      "  border: 1px solid #e4e4e7;",
      "  border-radius: 8px;",
      "  font-size: 14px;",
      "}",
      ".list button {",
      "  border: 1px solid #d4d4d8;",
      "  background: transparent;",
      "  border-radius: 6px;",
      "  padding: 4px 8px;",
      "  font-size: 12px;",
      "  cursor: pointer;",
      "}",
    ].join("\n"),
    "app.js": [
      `const initialItems = [${JSON.stringify(`${titleText} landing flow`)}, "Client review checkpoint", "Production deploy check"];`,
      "const state = { items: initialItems.slice() };",
      'const listEl = document.getElementById("item-list");',
      'const inputEl = document.getElementById("item-input");',
      'const addBtn = document.getElementById("add-btn");',
      "",
      "function render() {",
      "  if (!listEl) return;",
      '  listEl.innerHTML = "";',
      "  state.items.forEach((label, idx) => {",
      '    const li = document.createElement("li");',
      '    const span = document.createElement("span");',
      "    span.textContent = label;",
      '    const btn = document.createElement("button");',
      '    btn.type = "button";',
      '    btn.textContent = "Remove";',
      '    btn.addEventListener("click", () => {',
      "      state.items.splice(idx, 1);",
      "      render();",
      "    });",
      "    li.append(span, btn);",
      "    listEl.appendChild(li);",
      "  });",
      "}",
      "",
      'if (addBtn && inputEl) {',
      '  addBtn.addEventListener("click", () => {',
      "    const next = inputEl.value.trim();",
      "    if (!next) return;",
      "    state.items.unshift(next);",
      '    inputEl.value = "";',
      "    render();",
      "  });",
      "}",
      "render();",
    ].join("\n"),
    "README.txt": `${titleText} (v${ver})\nInstant Browser Studio bundle exported from slop.tech.\n`,
  }
}

export function searchStudioFiles(
  files: StudioFileMap,
  query: string,
  maxMatches = 100,
): ReadonlyArray<StudioSearchMatch> {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const matches: Array<StudioSearchMatch> = []
  const paths = Object.keys(files).sort()

  for (const filePath of paths) {
    const content = files[filePath] ?? ""
    const lines = content.split(/\r?\n/)
    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx] ?? ""
      if (line.toLowerCase().includes(needle)) {
        matches.push({
          path: filePath,
          lineNumber: idx + 1,
          lineText: line.trim().slice(0, 140),
        })
        if (matches.length >= maxMatches) return matches
      }
    }
  }
  return matches
}

export function buildUnifiedDiff(before: string, after: string): string {
  if (before === after) return ""
  const oldLines = before.split("\n")
  const newLines = after.split("\n")
  const m = oldLines.length
  const n = newLines.length

  const table: Array<Int32Array> = Array.from({ length: m + 1 }, () => new Int32Array(n + 1))
  for (let i = m - 1; i >= 0; i -= 1) {
    const row = table[i]
    const nextRow = table[i + 1]
    if (!row || !nextRow) continue
    for (let j = n - 1; j >= 0; j -= 1) {
      if (oldLines[i] === newLines[j]) {
        row[j] = (nextRow[j + 1] ?? 0) + 1
      } else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0)
      }
    }
  }

  const out: Array<string> = [`@@ -1,${m} +1,${n} @@`]
  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      out.push(` ${oldLines[i] ?? ""}`)
      i += 1
      j += 1
    } else if ((table[i + 1]?.[j] ?? 0) >= (table[i]?.[j + 1] ?? 0)) {
      out.push(`-${oldLines[i] ?? ""}`)
      i += 1
    } else {
      out.push(`+${newLines[j] ?? ""}`)
      j += 1
    }
  }
  while (i < m) {
    out.push(`-${oldLines[i] ?? ""}`)
    i += 1
  }
  while (j < n) {
    out.push(`+${newLines[j] ?? ""}`)
    j += 1
  }
  return out.join("\n")
}

const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    tbl[n] = c >>> 0
  }
  return tbl
})()

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) {
    const idx = (crc ^ byte) & 0xff
    crc = (CRC32_TABLE[idx] ?? 0) ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

export function buildStudioZip(files: StudioFileMap): Uint8Array {
  const encoder = new TextEncoder()
  const localParts: Array<Uint8Array> = []
  const centralParts: Array<Uint8Array> = []
  let offset = 0
  let entryCount = 0

  for (const rawPath of Object.keys(files).sort()) {
    const safePath = normalizeStudioPath(rawPath)
    if (!safePath) continue
    const nameBytes = encoder.encode(safePath)
    const dataBytes = encoder.encode(files[rawPath] ?? "")
    const crc = computeCrc32(dataBytes)

    const localHeader = new Uint8Array(30 + nameBytes.length)
    const localView = new DataView(localHeader.buffer)
    localView.setUint32(0, 0x04034b50, true)
    localView.setUint16(4, 20, true)
    localView.setUint16(6, 0x0800, true)
    localView.setUint16(8, 0, true)
    localView.setUint32(14, crc, true)
    localView.setUint32(18, dataBytes.length, true)
    localView.setUint32(22, dataBytes.length, true)
    localView.setUint16(26, nameBytes.length, true)
    localHeader.set(nameBytes, 30)

    localParts.push(localHeader, dataBytes)

    const centralHeader = new Uint8Array(46 + nameBytes.length)
    const centralView = new DataView(centralHeader.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(4, 20, true)
    centralView.setUint16(6, 20, true)
    centralView.setUint16(8, 0x0800, true)
    centralView.setUint16(10, 0, true)
    centralView.setUint32(16, crc, true)
    centralView.setUint32(20, dataBytes.length, true)
    centralView.setUint32(24, dataBytes.length, true)
    centralView.setUint16(28, nameBytes.length, true)
    centralView.setUint32(42, offset, true)
    centralHeader.set(nameBytes, 46)

    centralParts.push(centralHeader)
    offset += localHeader.length + dataBytes.length
    entryCount += 1
  }

  let centralSize = 0
  for (const part of centralParts) centralSize += part.length

  const eocd = new Uint8Array(22)
  const eocdView = new DataView(eocd.buffer)
  eocdView.setUint32(0, 0x06054b50, true)
  eocdView.setUint16(8, entryCount, true)
  eocdView.setUint16(10, entryCount, true)
  eocdView.setUint32(12, centralSize, true)
  eocdView.setUint32(16, offset, true)

  const totalLength = offset + centralSize + eocd.length
  const archive = new Uint8Array(totalLength)
  let cursor = 0
  for (const part of localParts) {
    archive.set(part, cursor)
    cursor += part.length
  }
  for (const part of centralParts) {
    archive.set(part, cursor)
    cursor += part.length
  }
  archive.set(eocd, cursor)
  return archive
}
