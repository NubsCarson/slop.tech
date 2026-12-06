// spec/chat/index.md, "Story: Talk to one chat per project"; spec/chat/index.md, "Story: Attach files to a prompt or message"
export {
  ALLOWED_ATTACHMENT_ACCEPT,
  ALLOWED_ATTACHMENT_EXTENSIONS,
  ALLOWED_ATTACHMENT_MIME_TYPES,
  ALLOWED_ATTACHMENT_SUMMARY,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_ATTACHMENT_BYTES,
  MAX_TOTAL_ATTACHMENT_BYTES,
  canonicalMimeType,
  classifyAttachment,
  defaultEncodingFor,
  formatAttachmentBytes,
  formatAttachmentPromptContext,
  normalizeAttachment,
  stripDataUrlPrefix,
  validateAttachmentBatch,
} from "./attachments.ts"
export type {
  AttachmentEncoding,
  AttachmentKind,
  AttachmentRejectionReason,
  AttachmentValidationResult,
  PromptAttachment,
  PromptAttachmentInput,
} from "./attachments.ts"
export { chat, groupOf, snapshotOf } from "./chat.vibe"
export type { ThreadGroup, ThreadSnapshot, ThreadTurn } from "./chat.vibe"
export { ChatProviders, makeChatProviders } from "./providers.vibe"
export type { HarnessDispatch, LlmReply } from "./providers.vibe"
