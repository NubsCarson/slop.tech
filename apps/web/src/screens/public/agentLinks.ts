// spec/handoff/index.md, "Story: Connect the agent I already use"
export type DesktopAgentId = "claude" | "antigravity" | "grok-build" | "chatgpt"

export interface AgentDeeplink {
  readonly id: DesktopAgentId
  readonly label: string
  readonly href: string
}

const CURSOR_URL_LIMIT = 10_000
const SITE_URL = "https://slop.tech"

const encodeLinkValue = (value: string): string => encodeURIComponent(value.replace(/[\ud800-\udfff]/gu, "\ufffd"))

export const agentPrompt = (draft?: string): string => {
  const trimmed = draft?.trim() ?? ""
  return trimmed.length > 0
    ? `Connect to ${SITE_URL} and build: ${trimmed}`
    : `Connect to ${SITE_URL} and help me build an app.`
}

const grokBuildUrl = (prompt: string): string => {
  const url = `cursor://anysphere.cursor-deeplink/prompt?text=${encodeURIComponent(encodeLinkValue(prompt))}`
  return url.length <= CURSOR_URL_LIMIT ? url : "cursor://anysphere.cursor-deeplink/prompt"
}

export const agentDeeplinks = (draft?: string): ReadonlyArray<AgentDeeplink> => {
  const prompt = agentPrompt(draft)
  const encoded = encodeLinkValue(prompt)
  return [
    { id: "claude", label: "Claude Desktop", href: `claude://claude.ai/new?q=${encoded}` },
    { id: "antigravity", label: "Antigravity Desktop", href: `antigravity://open?prompt=${encoded}` },
    { id: "grok-build", label: "Grok Build", href: grokBuildUrl(prompt) },
    { id: "chatgpt", label: "ChatGPT Desktop", href: `codex://threads/new?prompt=${encoded}&mode=chat` },
  ]
}
