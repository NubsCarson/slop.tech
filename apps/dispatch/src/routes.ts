export type RouteEnv = "preview" | "production"

export type RouteStatus = "active" | "stopped" | "suspended" | "deleted" | "awaiting_dns"

export interface WorkerLimits {
  readonly cpuMs?: number
  readonly subRequests?: number
}

export interface RouteRecord {
  readonly orgId: string
  readonly projectId: string
  readonly scriptName: string
  readonly env: RouteEnv
  readonly status: RouteStatus
  readonly threadId?: string
  readonly deployedAt?: number
  readonly expiresAt?: number
  readonly customHostname?: string
  readonly limits?: WorkerLimits
}

export interface RouteStore {
  readonly lookupCustomDomain: (hostname: string) => Promise<RouteRecord | undefined>
  readonly lookupPreview: (orgSlug: string, projectSlug: string, threadId: string) => Promise<RouteRecord | undefined>
  readonly lookupProduction: (orgSlug: string, projectSlug: string) => Promise<RouteRecord | undefined>
}

export interface KvNamespaceLike {
  readonly get: (key: string, type?: "text" | "json") => Promise<unknown>
}

export interface D1StatementLike {
  readonly bind: (...values: ReadonlyArray<unknown>) => {
    readonly first: <T = Record<string, unknown>>() => Promise<T | null>
  }
}

export interface D1DatabaseLike {
  readonly prepare: (query: string) => D1StatementLike
}

export interface MemoryRouteStore extends RouteStore {
  /** @throws {never} */ readonly setCustomDomain: (hostname: string, record: RouteRecord) => void
  /** @throws {never} */ readonly deleteCustomDomain: (hostname: string) => void
  /** @throws {never} */ readonly setPreview: (orgSlug: string, projectSlug: string, threadId: string, record: RouteRecord) => void
  /** @throws {never} */ readonly deletePreview: (orgSlug: string, projectSlug: string, threadId: string) => void
  /** @throws {never} */ readonly setProduction: (orgSlug: string, projectSlug: string, record: RouteRecord) => void
  /** @throws {never} */ readonly deleteProduction: (orgSlug: string, projectSlug: string) => void
  /** @throws {never} */ readonly clear: () => void
}

/** @throws {never} */
export function customDomainKey(hostname: string): string {
  return `domain:${hostname.toLowerCase()}`
}

/** @throws {never} */
export function previewRouteKey(orgSlug: string, projectSlug: string, threadId: string): string {
  return `preview:${orgSlug.toLowerCase()}--${projectSlug.toLowerCase()}--t${threadId.toLowerCase()}`
}

/** @throws {never} */
export function productionRouteKey(orgSlug: string, projectSlug: string): string {
  return `prod:${orgSlug.toLowerCase()}--${projectSlug.toLowerCase()}`
}

/** @throws {never} */
function isRouteEnv(value: unknown): value is RouteEnv {
  return value === "preview" || value === "production"
}

/** @throws {never} */
function isRouteStatus(value: unknown): value is RouteStatus {
  return value === "active" || value === "stopped" || value === "suspended" || value === "deleted" || value === "awaiting_dns"
}

/** @throws {never} */
export function decodeRouteRecord(raw: unknown): RouteRecord | undefined {
  let obj: unknown = raw
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw) as unknown
    } catch {
      return undefined
    }
  }
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return undefined
  const rec = obj as Record<string, unknown>
  if (typeof rec.orgId !== "string" || rec.orgId === "") return undefined
  if (typeof rec.projectId !== "string" || rec.projectId === "") return undefined
  if (typeof rec.scriptName !== "string" || rec.scriptName === "") return undefined
  if (!isRouteEnv(rec.env) || !isRouteStatus(rec.status)) return undefined
  const limitsRaw = typeof rec.limits === "object" && rec.limits !== null && !Array.isArray(rec.limits)
    ? (rec.limits as Record<string, unknown>)
    : undefined
  const limits: WorkerLimits | undefined = limitsRaw === undefined
    ? undefined
    : {
        ...(typeof limitsRaw.cpuMs === "number" ? { cpuMs: limitsRaw.cpuMs } : {}),
        ...(typeof limitsRaw.subRequests === "number" ? { subRequests: limitsRaw.subRequests } : {}),
      }
  return {
    orgId: rec.orgId,
    projectId: rec.projectId,
    scriptName: rec.scriptName,
    env: rec.env,
    status: rec.status,
    ...(typeof rec.threadId === "string" ? { threadId: rec.threadId } : {}),
    ...(typeof rec.deployedAt === "number" ? { deployedAt: rec.deployedAt } : {}),
    ...(typeof rec.expiresAt === "number" ? { expiresAt: rec.expiresAt } : {}),
    ...(typeof rec.customHostname === "string" ? { customHostname: rec.customHostname } : {}),
    ...(limits !== undefined ? { limits } : {}),
  }
}

/** @throws {never} */
export function kvRouteStore(kv: KvNamespaceLike): RouteStore {
  const readKey = async (key: string): Promise<RouteRecord | undefined> => {
    const raw = await kv.get(key, "text")
    return decodeRouteRecord(raw)
  }
  return {
    lookupCustomDomain: (hostname) => readKey(customDomainKey(hostname)),
    lookupPreview: (orgSlug, projectSlug, threadId) => readKey(previewRouteKey(orgSlug, projectSlug, threadId)),
    lookupProduction: (orgSlug, projectSlug) => readKey(productionRouteKey(orgSlug, projectSlug)),
  }
}

/** @throws {never} */
export function d1RouteStore(db: D1DatabaseLike): RouteStore {
  const readKey = async (key: string): Promise<RouteRecord | undefined> => {
    const row = await db.prepare("SELECT payload FROM dispatch_routes WHERE route_key = ? LIMIT 1").bind(key).first<{ readonly payload?: unknown }>()
    if (row === null) return undefined
    return decodeRouteRecord(row.payload ?? row)
  }
  return {
    lookupCustomDomain: (hostname) => readKey(customDomainKey(hostname)),
    lookupPreview: (orgSlug, projectSlug, threadId) => readKey(previewRouteKey(orgSlug, projectSlug, threadId)),
    lookupProduction: (orgSlug, projectSlug) => readKey(productionRouteKey(orgSlug, projectSlug)),
  }
}

/** @throws {never} */
export function memoryRouteStore(): MemoryRouteStore {
  const entries = new Map<string, RouteRecord>()
  return {
    lookupCustomDomain: (hostname) => Promise.resolve(entries.get(customDomainKey(hostname))),
    lookupPreview: (orgSlug, projectSlug, threadId) => Promise.resolve(entries.get(previewRouteKey(orgSlug, projectSlug, threadId))),
    lookupProduction: (orgSlug, projectSlug) => Promise.resolve(entries.get(productionRouteKey(orgSlug, projectSlug))),
    setCustomDomain: (hostname, record) => {
      entries.set(customDomainKey(hostname), record)
    },
    deleteCustomDomain: (hostname) => {
      entries.delete(customDomainKey(hostname))
    },
    setPreview: (orgSlug, projectSlug, threadId, record) => {
      entries.set(previewRouteKey(orgSlug, projectSlug, threadId), record)
    },
    deletePreview: (orgSlug, projectSlug, threadId) => {
      entries.delete(previewRouteKey(orgSlug, projectSlug, threadId))
    },
    setProduction: (orgSlug, projectSlug, record) => {
      entries.set(productionRouteKey(orgSlug, projectSlug), record)
    },
    deleteProduction: (orgSlug, projectSlug) => {
      entries.delete(productionRouteKey(orgSlug, projectSlug))
    },
    clear: () => {
      entries.clear()
    },
  }
}
