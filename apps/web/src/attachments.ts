// spec/chat/index.md, "Story: Attach files to a prompt or message"
export type AttachmentKind = "Image" | "Html" | "Pdf" | "Markdown" | "Text"

export type AttachmentEncoding = "utf8" | "base64"

export const MAX_ATTACHMENTS_PER_MESSAGE = 10
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
export const MAX_TOTAL_ATTACHMENT_BYTES = 25 * 1024 * 1024

export const ALLOWED_ATTACHMENT_EXTENSIONS: Readonly<Record<AttachmentKind, ReadonlyArray<string>>> = {
  Image: [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"],
  Html: [".html", ".htm"],
  Pdf: [".pdf"],
  Markdown: [".md", ".markdown"],
  Text: [".txt"],
}

export const ALLOWED_ATTACHMENT_MIME_TYPES: Readonly<Record<AttachmentKind, ReadonlyArray<string>>> = {
  Image: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"],
  Html: ["text/html"],
  Pdf: ["application/pdf"],
  Markdown: ["text/markdown", "text/x-markdown"],
  Text: ["text/plain"],
}

export const ALLOWED_ATTACHMENT_ACCEPT =
  "image/*,.png,.jpg,.jpeg,.webp,.gif,.svg,.html,.htm,text/html,.pdf,application/pdf,.md,.markdown,text/markdown,.txt,text/plain"

export const ALLOWED_ATTACHMENT_SUMMARY = "Images, HTML, PDF, Markdown, or text files"

export interface PromptAttachment {
  readonly id: string
  readonly name: string
  readonly mimeType: string
  readonly kind: AttachmentKind
  readonly bytes: number
  readonly content?: string
  readonly encoding?: AttachmentEncoding
}

export interface PromptAttachmentInput {
  readonly id?: string
  readonly name: string
  readonly mimeType?: string
  readonly bytes: number
  readonly content?: string
  readonly encoding?: AttachmentEncoding
}

export type AttachmentRejectionReason =
  | "unsupported-type"
  | "invalid-size"
  | "file-too-large"
  | "too-many-files"
  | "total-size-exceeded"
  | "read-failed"

export type AttachmentValidationResult =
  | { readonly ok: true; readonly attachments: ReadonlyArray<PromptAttachment>; readonly totalBytes: number }
  | { readonly ok: false; readonly reason: AttachmentRejectionReason; readonly fileName: string; readonly message: string }

export interface HomeDraft {
  readonly prompt: string
  readonly attachments: ReadonlyArray<PromptAttachment>
}

const EXTENSION_TO_KIND: Readonly<Record<string, AttachmentKind>> = {
  ".png": "Image",
  ".jpg": "Image",
  ".jpeg": "Image",
  ".webp": "Image",
  ".gif": "Image",
  ".svg": "Image",
  ".html": "Html",
  ".htm": "Html",
  ".pdf": "Pdf",
  ".md": "Markdown",
  ".markdown": "Markdown",
  ".txt": "Text",
}

const EXTENSION_TO_MIME: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".html": "text/html",
  ".htm": "text/html",
  ".pdf": "application/pdf",
  ".md": "text/markdown",
  ".markdown": "text/markdown",
  ".txt": "text/plain",
}

const DEFAULT_MIME_BY_KIND: Readonly<Record<AttachmentKind, string>> = {
  Image: "image/png",
  Html: "text/html",
  Pdf: "application/pdf",
  Markdown: "text/markdown",
  Text: "text/plain",
}

const KIND_LABELS: Readonly<Record<AttachmentKind, string>> = {
  Image: "IMG",
  Html: "HTML",
  Pdf: "PDF",
  Markdown: "MD",
  Text: "TXT",
}

const KIND_NAMES: Readonly<Record<AttachmentKind, string>> = {
  Image: "Image",
  Html: "HTML",
  Pdf: "PDF",
  Markdown: "Markdown",
  Text: "Text",
}

const HOME_DRAFT_KEY = "slop.home-draft.v1"
const MAX_STORAGE_BYTES = 2_500_000

let nextAttachmentSeq = 1
let memoryDraft: HomeDraft | undefined

function extensionOf(name: string): string {
  const trimmed = name.trim().toLowerCase()
  const dot = trimmed.lastIndexOf(".")
  if (dot <= 0 || dot === trimmed.length - 1) return ""
  return trimmed.slice(dot)
}

function normalizeMime(mimeType: string | undefined): string {
  if (mimeType === undefined) return ""
  return (mimeType.split(";")[0] ?? "").trim().toLowerCase()
}

function classifyMime(mime: string): AttachmentKind | "unsupported" | undefined {
  if (mime === "" || mime === "application/octet-stream") return undefined
  if (mime.startsWith("image/")) return "Image"
  if (mime === "text/html") return "Html"
  if (mime === "application/pdf") return "Pdf"
  if (mime === "text/markdown" || mime === "text/x-markdown") return "Markdown"
  if (mime === "text/plain") return "Text"
  return "unsupported"
}

export function classifyAttachment(name: string, mimeType?: string): AttachmentKind | undefined {
  const ext = extensionOf(name)
  const extKind = ext === "" ? undefined : EXTENSION_TO_KIND[ext]
  const mime = normalizeMime(mimeType)
  const mimeKind = classifyMime(mime)
  if (mimeKind === "unsupported") return undefined
  if (mimeKind === undefined) return extKind
  if (extKind === undefined) return mimeKind
  if (extKind === mimeKind) return extKind
  if (mimeKind === "Text" && (extKind === "Markdown" || extKind === "Html")) return extKind
  return undefined
}

export function canonicalMimeType(name: string, kind: AttachmentKind, mimeType?: string): string {
  const mime = normalizeMime(mimeType)
  if (mime !== "" && mime !== "application/octet-stream") {
    if (kind === "Markdown" && mime === "text/plain") return "text/markdown"
    if (kind === "Html" && mime === "text/plain") return "text/html"
    return mime
  }
  const ext = extensionOf(name)
  return EXTENSION_TO_MIME[ext] ?? DEFAULT_MIME_BY_KIND[kind]
}

export function defaultEncodingFor(kind: AttachmentKind, mimeType: string): AttachmentEncoding {
  if (kind === "Image" && mimeType !== "image/svg+xml") return "base64"
  if (kind === "Pdf") return "base64"
  return "utf8"
}

export function formatAttachmentBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function attachmentKindLabel(kind: AttachmentKind): string {
  return KIND_LABELS[kind]
}

export function attachmentKindName(kind: AttachmentKind): string {
  return KIND_NAMES[kind]
}

export function stripDataUrlPrefix(content: string): string {
  const trimmed = content.trim()
  const marker = ";base64,"
  const idx = trimmed.indexOf(marker)
  if (trimmed.startsWith("data:") && idx >= 0) {
    return trimmed.slice(idx + marker.length)
  }
  return trimmed
}

export function attachmentPreviewSrc(attachment: PromptAttachment): string | undefined {
  if (attachment.kind !== "Image") return undefined
  const raw = attachment.content?.trim()
  if (!raw) return undefined
  if (raw.startsWith("data:")) return raw
  if (attachment.mimeType === "image/svg+xml" && attachment.encoding !== "base64") {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}`
  }
  return `data:${attachment.mimeType};base64,${raw}`
}

export function normalizeAttachment(input: PromptAttachmentInput, fallbackIndex: number = 0): PromptAttachment | undefined {
  const name = input.name.trim()
  if (name === "") return undefined
  if (!Number.isSafeInteger(input.bytes) || input.bytes < 0 || input.bytes > MAX_ATTACHMENT_BYTES) return undefined
  const kind = classifyAttachment(name, input.mimeType)
  if (kind === undefined) return undefined
  const mimeType = canonicalMimeType(name, kind, input.mimeType)
  const encoding = input.encoding ?? defaultEncodingFor(kind, mimeType)
  const cleanName = name.replace(/[^A-Za-z0-9.-]/g, "-")
  const id = input.id !== undefined && input.id.trim() !== ""
    ? input.id.trim()
    : `att-${fallbackIndex + 1}-${cleanName}`
  return {
    id,
    name,
    mimeType,
    kind,
    bytes: input.bytes,
    ...(input.content === undefined ? {} : { content: input.content }),
    encoding,
  }
}

export function validateAttachmentBatch(
  incoming: ReadonlyArray<PromptAttachmentInput>,
  existing: ReadonlyArray<PromptAttachment> = [],
): AttachmentValidationResult {
  let count = existing.length
  let totalBytes = existing.reduce((sum, item) => sum + item.bytes, 0)
  const accepted: Array<PromptAttachment> = []
  for (let i = 0; i < incoming.length; i += 1) {
    const raw = incoming[i]
    if (raw === undefined) continue
    const fileName = raw.name.trim() || "unnamed file"
    const kind = classifyAttachment(fileName, raw.mimeType)
    if (kind === undefined) {
      return {
        ok: false,
        reason: "unsupported-type",
        fileName,
        message: `${fileName} is not a supported file type. Allowed: ${ALLOWED_ATTACHMENT_SUMMARY}.`,
      }
    }
    if (!Number.isSafeInteger(raw.bytes) || raw.bytes < 0) {
      return {
        ok: false,
        reason: "invalid-size",
        fileName,
        message: `${fileName} has an invalid file size.`,
      }
    }
    if (raw.bytes > MAX_ATTACHMENT_BYTES) {
      return {
        ok: false,
        reason: "file-too-large",
        fileName,
        message: `${fileName} is larger than the ${formatAttachmentBytes(MAX_ATTACHMENT_BYTES)} per-file limit.`,
      }
    }
    if (count + 1 > MAX_ATTACHMENTS_PER_MESSAGE) {
      return {
        ok: false,
        reason: "too-many-files",
        fileName,
        message: `At most ${MAX_ATTACHMENTS_PER_MESSAGE} files can be attached per message.`,
      }
    }
    if (totalBytes + raw.bytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      return {
        ok: false,
        reason: "total-size-exceeded",
        fileName,
        message: `Attachments exceed the ${formatAttachmentBytes(MAX_TOTAL_ATTACHMENT_BYTES)} total per-message limit.`,
      }
    }
    const normalized = normalizeAttachment(raw, count)
    if (normalized === undefined) {
      return {
        ok: false,
        reason: "unsupported-type",
        fileName,
        message: `${fileName} could not be attached.`,
      }
    }
    accepted.push(normalized)
    count += 1
    totalBytes += normalized.bytes
  }
  return { ok: true, attachments: accepted, totalBytes }
}

export function toAttachmentInput(attachment: PromptAttachment): PromptAttachmentInput {
  return {
    id: attachment.id,
    name: attachment.name,
    mimeType: attachment.mimeType,
    bytes: attachment.bytes,
    ...(attachment.content === undefined ? {} : { content: attachment.content }),
    ...(attachment.encoding === undefined ? {} : { encoding: attachment.encoding }),
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000
  const parts: Array<string> = []
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)))
  }
  return btoa(parts.join(""))
}

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return await file.text()
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "")
    reader.onerror = () => reject(new Error("Could not read file"))
    reader.readAsText(file)
  })
}

async function readFileBase64(file: File): Promise<string> {
  if (typeof FileReader !== "undefined") {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read file")))
        reader.onerror = () => reject(new Error("Could not read file"))
        reader.readAsDataURL(file)
      })
      return stripDataUrlPrefix(dataUrl)
    } catch {
      if (typeof file.arrayBuffer !== "function") throw new Error("Could not read file")
    }
  }
  if (typeof file.arrayBuffer === "function") {
    const buffer = await file.arrayBuffer()
    return bytesToBase64(new Uint8Array(buffer))
  }
  throw new Error("Could not read file")
}

export async function readBrowserFiles(
  files: ReadonlyArray<File>,
  existing: ReadonlyArray<PromptAttachment> = [],
): Promise<AttachmentValidationResult> {
  if (files.length === 0) {
    return { ok: true, attachments: [], totalBytes: existing.reduce((sum, item) => sum + item.bytes, 0) }
  }
  const descriptors: ReadonlyArray<PromptAttachmentInput> = files.map((file) => {
    const cleanName = (file.name.trim() || "file").replace(/[^A-Za-z0-9.-]/g, "-")
    return {
      id: `att-${nextAttachmentSeq++}-${cleanName}`,
      name: file.name,
      mimeType: file.type || undefined,
      bytes: file.size,
    }
  })
  const precheck = validateAttachmentBatch(descriptors, existing)
  if (!precheck.ok) return precheck

  const loaded: Array<PromptAttachment> = []
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i]
    const meta = precheck.attachments[i]
    if (file === undefined || meta === undefined) continue
    try {
      const encoding = meta.encoding ?? defaultEncodingFor(meta.kind, meta.mimeType)
      const content = encoding === "base64" ? await readFileBase64(file) : await readFileText(file)
      loaded.push({ ...meta, content, encoding })
    } catch {
      return {
        ok: false,
        reason: "read-failed",
        fileName: meta.name,
        message: `Could not read ${meta.name}. Try attaching it again.`,
      }
    }
  }
  return { ok: true, attachments: loaded, totalBytes: precheck.totalBytes }
}

const isAttachmentKind = (value: unknown): value is AttachmentKind =>
  value === "Image" || value === "Html" || value === "Pdf" || value === "Markdown" || value === "Text"

export function isPromptAttachment(value: unknown): value is PromptAttachment {
  if (typeof value !== "object" || value === null) return false
  const record = value as Record<string, unknown>
  if (typeof record.id !== "string" || record.id.trim() === "") return false
  if (typeof record.name !== "string" || record.name.trim() === "") return false
  if (typeof record.mimeType !== "string") return false
  if (!isAttachmentKind(record.kind)) return false
  if (typeof record.bytes !== "number" || !Number.isSafeInteger(record.bytes) || record.bytes < 0) return false
  if (record.content !== undefined && typeof record.content !== "string") return false
  if (record.encoding !== undefined && record.encoding !== "utf8" && record.encoding !== "base64") return false
  return true
}

function stripContentForStorage(attachments: ReadonlyArray<PromptAttachment>): ReadonlyArray<PromptAttachment> {
  return attachments.map(({ content: _content, ...rest }) => rest)
}

export function saveHomeDraft(draft: HomeDraft): boolean {
  const cleanPrompt = draft.prompt
  const cleanAttachments = draft.attachments.slice(0, MAX_ATTACHMENTS_PER_MESSAGE)
  if (cleanPrompt.trim() === "" && cleanAttachments.length === 0) {
    clearHomeDraft()
    return true
  }
  const normalized: HomeDraft = { prompt: cleanPrompt, attachments: cleanAttachments }
  memoryDraft = normalized
  if (typeof window === "undefined") return true
  try {
    const serialized = JSON.stringify(normalized)
    if (serialized.length <= MAX_STORAGE_BYTES) {
      window.sessionStorage.setItem(HOME_DRAFT_KEY, serialized)
      return true
    }
    const compact = JSON.stringify({ prompt: cleanPrompt, attachments: stripContentForStorage(cleanAttachments) })
    window.sessionStorage.setItem(HOME_DRAFT_KEY, compact)
    return false
  } catch {
    try {
      const compact = JSON.stringify({ prompt: cleanPrompt, attachments: stripContentForStorage(cleanAttachments) })
      window.sessionStorage.setItem(HOME_DRAFT_KEY, compact)
    } catch {
      return false
    }
    return false
  }
}

export function loadHomeDraft(): HomeDraft {
  if (memoryDraft !== undefined) return memoryDraft
  if (typeof window === "undefined") return { prompt: "", attachments: [] }
  try {
    const raw = window.sessionStorage.getItem(HOME_DRAFT_KEY)
    if (!raw) return { prompt: "", attachments: [] }
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== "object" || parsed === null) return { prompt: "", attachments: [] }
    const record = parsed as Record<string, unknown>
    const prompt = typeof record.prompt === "string" ? record.prompt : ""
    const attachments = Array.isArray(record.attachments) ? record.attachments.filter(isPromptAttachment) : []
    return { prompt, attachments }
  } catch {
    return { prompt: "", attachments: [] }
  }
}

export function clearHomeDraft(): void {
  memoryDraft = undefined
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.removeItem(HOME_DRAFT_KEY)
  } catch {
    return
  }
}
