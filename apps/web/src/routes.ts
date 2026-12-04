export type Place =
  | "home" | "pricing" | "connect" | "start" | "signin" | "review" | "approve"
  | "projects" | "chat" | "prd" | "design" | "ship" | "settings" | "agents" | "billing" | "team" | "account" | "staff"

export type Shell = "public" | "bare" | "org" | "project"

export type Param = "org" | "project" | "thread" | "section" | "target" | "link" | "ask"
export type Params = Partial<Record<Param, string>>

interface RouteDef {
  readonly place: Place
  readonly shell: Shell
  readonly title: string
  readonly watches: ReadonlyArray<string>
}

export const routes = {
  "/": { place: "home", shell: "public", title: "", watches: [] },
  "/pricing": { place: "pricing", shell: "public", title: "Pricing", watches: [] },
  "/connect": { place: "connect", shell: "public", title: "Use your agent", watches: [] },
  "/start": { place: "start", shell: "public", title: "Connect your agent", watches: [] },
  "/signin": { place: "signin", shell: "public", title: "Sign in", watches: [] },
  "/r/:link": { place: "review", shell: "bare", title: "Review", watches: ["project › review"] },
  "/approve/:ask": { place: "approve", shell: "bare", title: "Approve", watches: ["person › approvals"] },
  "/:org": { place: "projects", shell: "org", title: "Projects", watches: ["org › billing", "D1 projects of the org"] },
  "/:org/:project/chat/:thread?": { place: "chat", shell: "project", title: "Chat", watches: ["project › projects, pool", "thread › chat, checks, handoff"] },
  "/:org/:project/prd/:section?": { place: "prd", shell: "project", title: "PRD", watches: ["project › prd"] },
  "/:org/:project/design": { place: "design", shell: "project", title: "Design", watches: ["project › review"] },
  "/:org/:project/ship/:target?": { place: "ship", shell: "project", title: "Ship", watches: ["project › hosting, builds"] },
  "/:org/:project/settings/:section?": { place: "settings", shell: "org", title: "Project settings", watches: ["project › projects, hosting, pool", "container › containers"] },
  "/:org/agents": { place: "agents", shell: "org", title: "Agents", watches: ["person › agents"] },
  "/:org/billing": { place: "billing", shell: "org", title: "Billing", watches: ["org › billing, keys"] },
  "/:org/team/:section?": { place: "team", shell: "org", title: "Team", watches: ["org › identity"] },
  "/account/:section?": { place: "account", shell: "org", title: "Your account", watches: ["person › approvals"] },
  "/staff/:section?": { place: "staff", shell: "org", title: "Staff console", watches: ["platform › keys", "D1 margins, sweeps"] },
} as const satisfies Record<string, RouteDef>

export type Pattern = keyof typeof routes
export type Route = (typeof routes)[Pattern] & { readonly pattern: Pattern; readonly params: Params; readonly query: URLSearchParams }

export const spine = [
  ["chat", "Chat", "chat"],
  ["prd", "PRD", "doc"],
  ["design", "Design", "design"],
  ["ship", "Ship", "ship"],
] as const

export const orgPlaces = [
  ["agents", "Agents", "agents"],
  ["billing", "Billing", "receipt"],
  ["team", "Team", "team"],
] as const

export const reservedProjectNames: ReadonlySet<string> = new Set(orgPlaces.map(([place]) => place))

const decodeSegment = (segment: string) => {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

const segmentsOf = (path: string) => path.split("/").filter(Boolean).map(decodeSegment)

const patterns = (Object.keys(routes) as Pattern[]).map((pattern) => {
  const parts = segmentsOf(pattern)
  return { pattern, parts, literals: parts.filter((part) => !part.startsWith(":")).length }
})

const bind = (parts: ReadonlyArray<string>, segments: ReadonlyArray<string>): Params | undefined => {
  const required = parts.filter((part) => !part.endsWith("?")).length
  if (segments.length < required || segments.length > parts.length) return undefined
  const params: Params = {}
  for (const [i, part] of parts.entries()) {
    const segment = segments[i]
    if (!part.startsWith(":")) {
      if (segment !== part) return undefined
      continue
    }
    if (segment !== undefined) params[part.slice(1).replace(/\?$/, "") as Param] = segment
  }
  return params
}

export function match(pathname: string, search = ""): Route | undefined {
  const segments = segmentsOf(pathname)
  const found = patterns
    .map((p) => ({ ...p, params: bind(p.parts, segments) }))
    .filter((p) => p.params !== undefined)
    .sort((a, b) => b.literals - a.literals)[0]
  if (found === undefined || found.params === undefined) return undefined
  return { ...routes[found.pattern], pattern: found.pattern, params: found.params, query: new URLSearchParams(search) }
}

export function href(pattern: Pattern, params: Params = {}, query: Record<string, string | undefined> = {}): string {
  const path = segmentsOf(pattern)
    .map((part) => (part.startsWith(":") ? params[part.slice(1).replace(/\?$/, "") as Param] : part))
    .filter((part): part is string => part !== undefined)
    .map(encodeURIComponent)
    .join("/")
  const pairs = Object.entries(query).filter((pair): pair is [string, string] => pair[1] !== undefined)
  return `/${path}${pairs.length ? `?${new URLSearchParams(pairs)}` : ""}`
}

export const placePattern = (place: Place): Pattern => (Object.keys(routes) as Pattern[]).find((pattern) => routes[pattern].place === place)!

export interface AliasFacts {
  readonly sectionOf?: (spec: string) => string | undefined
  readonly newestRunningThread?: () => string | undefined
}

interface Hash {
  readonly name: string
  readonly segs: ReadonlyArray<string>
  readonly params: Record<string, string>
}

const parseHash = (hash: string): Hash => {
  const raw = hash.replace(/^#/, "")
  const q = raw.indexOf("?")
  const [name = "", ...segs] = (q < 0 ? raw : raw.slice(0, q)).split("/")
  return { name, segs: segs.filter(Boolean), params: Object.fromEntries(new URLSearchParams(q < 0 ? "" : raw.slice(q + 1))) }
}

const deviceTarget: Record<string, string> = { ios: "ios", android: "android", browser: "web", desktop: "macos" }

type Where = { readonly org?: string; readonly project?: string }
type Resolve = (h: Hash, at: Where, facts: AliasFacts) => string | undefined

const inProject = (place: string, rest: (h: Hash) => ReadonlyArray<string> = (h) => h.segs, query: (h: Hash) => Record<string, string> = (h) => h.params): Resolve =>
  (h, at) => (at.org && at.project ? `${href("/:org", { org: at.org })}/${encodeURIComponent(at.project)}/${[place, ...rest(h)].map(encodeURIComponent).join("/")}${Object.keys(query(h)).length ? `?${new URLSearchParams(query(h))}` : ""}` : undefined)

const inOrg = (place: string): Resolve => (h, at) => (at.org ? `${href("/:org", { org: at.org })}/${[place, ...h.segs].map(encodeURIComponent).join("/")}` : undefined)

const top = (pattern: Pattern, param?: Param): Resolve => (h) => {
  const query = new URLSearchParams(h.params)
  const path = href(pattern, param && h.segs[0] ? { [param]: h.segs[0] } : {})
  return `${path}${query.size ? `?${query}` : ""}`
}

export const aliases: Readonly<Record<string, Resolve>> = {
  specs: (h, at, facts) => {
    const section = h.segs[0] === undefined ? undefined : facts.sectionOf?.(h.segs[0])
    return inProject("prd", () => (section ? [section] : []), (): Record<string, string> => (section && h.segs[0] ? { story: h.params.story ?? h.segs[0] } : {}))(h, at, facts)
  },
  runs: (h, at, facts) => {
    const device = h.params.device
    if (device) return inProject("ship", () => [deviceTarget[device] ?? "web"], () => ({ session: device }))(h, at, facts)
    const thread = facts.newestRunningThread?.()
    return inProject("chat", () => (thread ? [thread] : []), (): Record<string, string> => (thread ? { panel: "checks" } : {}))(h, at, facts)
  },
  containers: inProject("settings", () => ["machines"], () => ({})),
  cache: inProject("settings", () => ["machines"], () => ({})),
  repo: inProject("settings", () => ["code"], () => ({})),
  usage: inOrg("billing"),
  prefs: top("/account/:section?", "section"),
  admin: top("/staff/:section?", "section"),
  home: top("/"),
  pricing: top("/pricing"),
  connect: top("/connect"),
  start: top("/start"),
  signin: top("/signin"),
  review: (h, at, facts) => (h.segs[0] ? href("/r/:link", { link: h.segs[0] }) : inProject("design", () => [], () => ({}))(h, at, facts)),
  projects: (_h, at) => (at.org ? href("/:org", { org: at.org }) : undefined),
  chat: inProject("chat"),
  prd: inProject("prd"),
  design: inProject("design"),
  ship: inProject("ship"),
  settings: inProject("settings"),
  agents: inOrg("agents"),
  team: inOrg("team"),
}

export function canonical(url: { readonly pathname: string; readonly search: string; readonly hash: string }, facts: AliasFacts = {}): string | undefined {
  const route = match(url.pathname, url.search)
  const segments = segmentsOf(url.pathname)
  const bareProject = route === undefined && segments.length === 2 && !reservedProjectNames.has(segments[1])
  const at: Where = bareProject ? { org: segments[0], project: segments[1] } : { org: route?.params.org, project: route?.params.project }
  if (url.hash.length > 1) {
    const h = parseHash(url.hash)
    const to = aliases[h.name]?.(h, at, facts)
    if (to !== undefined) return to
  }
  return bareProject ? `${url.pathname.replace(/\/$/, "")}/chat${url.search}` : undefined
}
