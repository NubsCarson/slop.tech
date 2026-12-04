/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument -- the stand-in runs the frozen kit's existentially typed hosts until the W1-KIT runtime replaces it */
import { Context, Effect, PubSub, Schema, Stream } from "effect"
import type {
  AreaModule, BoundTool, CellDef, CellKind, CellRef, CellRuntime, Command, Evidence, Frame, GenMachine, Host,
  InstanceKey, Lens, Policies, Reply, SendIn, ToolError, ToolHandler, ToolInstance, Verified,
} from "@vc/kit"
import { CellStore, Clock, cellSchema } from "@vc/kit"

export * from "@vc/kit"

type Brand<T, B extends string> = T & { readonly __brand: B }
type AnyHost = Host<any, any, any, any, any>

const CurrentArea = Context.Service<"CurrentArea", string>("vc/stand-in/CurrentArea")
const kinds: ReadonlyArray<CellKind> = ["org", "project", "thread", "container", "person", "cache", "platform"]
const prefixes: Readonly<Record<string, string>> = { OrgId: "org_", ProjectId: "prj_", ThreadId: "thr_", ContainerId: "ctr_", PersonId: "per_", LeaseId: "lse_" }
const prefixOf = (brand: string) => prefixes[brand] ?? `${brand.toLowerCase()}_`

export const ids = {
  parse: <B extends string>(brand: B, input: unknown): Brand<string, B> | undefined =>
    typeof input === "string" && input.startsWith(prefixOf(brand)) ? input as Brand<string, B> : undefined,
  make: <B extends string>(brand: B): Brand<string, B> => `${prefixOf(brand)}${crypto.randomUUID()}` as Brand<string, B>,
}

export function cellName(ref: CellRef): string {
  switch (ref.kind) {
    case "org": return `org:${ref.org}`
    case "project": return `project:${ref.org}/${ref.project}`
    case "thread": return `thread:${ref.org}/${ref.project}/${ref.thread}`
    case "container": return `container:${ref.org}/${ref.project}/${ref.container}`
    case "person": return `person:${ref.person}`
    case "cache": return `cache:${ref.scope}`
    case "platform": return "platform"
  }
}

export function parseCellName(name: string): CellRef | undefined {
  const [kind = "", rest = ""] = name.split(/:(.*)/s)
  const [a = "", b = "", c = ""] = rest.split("/")
  switch (kind) {
    case "org": return { kind, org: a } as CellRef
    case "project": return { kind, org: a, project: b } as CellRef
    case "thread": return { kind, org: a, project: b, thread: c } as CellRef
    case "container": return { kind, org: a, project: b, container: c } as CellRef
    case "person": return { kind, person: a } as CellRef
    case "cache": return { kind, scope: a } as CellRef
    case "platform": return { kind: "platform" }
    default: return undefined
  }
}

export function verifiedFrom(evidence: Evidence): Verified {
  const { kind, ...rest } = evidence
  const principal = {
    session: "person", oauth: "agent", review: "reviewer", runToken: "run", delivered: "service", access: "staff",
  } as const
  return { kind: principal[kind], ...rest } as unknown as Verified
}

export function bindTools(
  instances: Readonly<Record<string, ToolInstance>>,
  inputs: Readonly<Record<string, BoundTool["input"]>>,
  handlers: Readonly<Record<string, ToolHandler<never, unknown>>>,
): ReadonlyArray<BoundTool> {
  return Object.keys(instances).map((name) => ({ instance: instances[name], input: inputs[name], handler: handlers[name] as unknown as BoundTool["handler"] }))
}

export function wholeState<S, Proof>(decodeState: (raw: unknown) => Effect.Effect<S, unknown>, initial: S): Lens<S, Proof, void> {
  return {
    load: (key) => Effect.gen(function* () {
      const store = yield* CellStore
      const area = yield* CurrentArea
      const [row] = store.rows<{ state: string }>("select state from machine where area = ? and key = ?", area, key)
      return row === undefined ? initial : yield* Effect.orElseSucceed(decodeState(JSON.parse(row.state)), () => initial)
    }) as Effect.Effect<S, never, any>,
    write: (key, accepted) => Effect.gen(function* () {
      const store = yield* CellStore
      const area = yield* CurrentArea
      store.run(
        "insert into machine (area, key, state, seq) values (?, ?, ?, 1) on conflict (area, key) do update set state = excluded.state, seq = seq + 1",
        area, key, JSON.stringify(accepted),
      )
    }) as Effect.Effect<void, never, any>,
  }
}

export function host<S, Ev extends { readonly type: string }, By, Proof, Detail = void>(
  gen: GenMachine<S, Ev, By, Proof>,
  options: Pick<Host<S, Ev, By, Proof, Detail>, "cell" | "self"> & Partial<Pick<Host<S, Ev, By, Proof, Detail>, "lens" | "clock" | "jobs" | "lease" | "redact">>,
): Host<S, Ev, By, Proof, Detail> {
  return {
    module: gen.module,
    cell: options.cell,
    lens: options.lens ?? (wholeState<S, Proof>(gen.decodeState, gen.initial) as unknown as Lens<S, Proof, Detail>),
    apply: gen.apply,
    decodeEvent: gen.decodeEvent,
    self: options.self,
    ...(options.clock === undefined ? {} : { clock: options.clock }),
    jobs: options.jobs ?? [],
    ...(options.lease === undefined ? {} : { lease: options.lease }),
    redact: options.redact ?? ((event) => event),
  }
}

export function cellsOf(areas: ReadonlyArray<AreaModule<string>>): { readonly [K in CellKind]: CellDef<K> } {
  const defOf = <K extends CellKind>(kind: K): CellDef<K> => {
    const here = areas.filter((area) => area.hosts.some((h: AnyHost) => h.cell === kind))
    return {
      kind,
      hosts: here.flatMap((area) => area.hosts.filter((h: AnyHost) => h.cell === kind)),
      tools: here.flatMap((area) => area.tools),
      emits: [],
      accepts: [],
      listens: here.flatMap((area) => area.listens),
    }
  }
  return Object.fromEntries(kinds.map((kind) => [kind, defOf(kind)])) as { readonly [K in CellKind]: CellDef<K> }
}

interface Published { readonly area: string; readonly key: InstanceKey; readonly frame: Frame }

const refused = (why: ToolError): Reply => ({ kind: "refused", why })

export function serveCell<K extends CellKind>(def: CellDef<K>, _ref: Extract<CellRef, { kind: K }>, _policy: Policies): Effect.Effect<CellRuntime, never, CellStore | "Courier" | Clock> {
  return Effect.gen(function* () {
    const store = yield* CellStore
    const clock = yield* Clock
    for (const ddl of cellSchema) store.run(ddl.replace("create table", "create table if not exists"))
    const published = yield* PubSub.unbounded<Published>()
    const frameOf = (area: string, key: InstanceKey): Frame | undefined => {
      const [row] = store.rows<{ state: string; seq: number }>("select state, seq from machine where area = ? and key = ?", area, key)
      return row === undefined ? undefined : { seq: row.seq, state: JSON.parse(row.state) }
    }
    const hostFor = (tool: BoundTool): AnyHost | undefined =>
      def.hosts.find((h) => h.module === tool.instance.fullName.split(".")[0]) ?? def.hosts[0]
    const inArea = <A, E>(owner: AnyHost, program: Effect.Effect<A, E, any>) =>
      Effect.provideService(Effect.provideService(program, CurrentArea, owner.module), CellStore, store) as Effect.Effect<A, E>
    const step = (owner: AnyHost, key: InstanceKey, event: { readonly type: string }, by: unknown) => Effect.gen(function* () {
      const before = yield* inArea(owner, owner.lens.load(key))
      const after = yield* Effect.mapError(owner.apply(before, event, by), (): ToolError => ({ kind: "Rejected", event: event.type }))
      yield* inArea(owner, owner.lens.write(key, after, undefined))
      const frame = frameOf(owner.module, key)
      if (frame !== undefined) yield* PubSub.publish(published, { area: owner.module, key, frame })
      const now = yield* clock.now
      const next = owner.clock?.(after, now, now).next
      if (next !== undefined) store.setAlarm(next)
      return { before, after, seq: frame?.seq ?? 0 }
    })
    const runTool = (c: Extract<Command, { kind: "tool" }>) => Effect.gen(function* () {
      const [done] = store.rows<{ result: string }>("select result from commands where key = ?", c.idem)
      if (done !== undefined) return JSON.parse(done.result) as Reply
      const tool = def.tools.find((t) => t.instance.fullName === c.tool)
      if (tool === undefined) return refused({ kind: "NotAnInput", issues: `no tool ${c.tool}` })
      const input = yield* Effect.result(Schema.decodeUnknownEffect(tool.input as Schema.Codec<unknown>)(c.input))
      if (input._tag === "Failure") return refused({ kind: "NotAnInput", issues: String(input.failure) })
      const owner = hostFor(tool)
      let seq = 0
      const send: SendIn = (key, event, by) => Effect.gen(function* () {
        if (owner === undefined) return yield* Effect.fail<ToolError>({ kind: "Rejected", event: String(event) })
        const stepped = yield* step(owner, key, event as { readonly type: string }, by)
        seq = stepped.seq
        return { before: stepped.before, after: stepped.after }
      })
      const outcome = yield* Effect.result(tool.handler.run(c.acting, input.success, send))
      const reply: Reply = outcome._tag === "Success" ? { kind: "done", value: outcome.success, seq } : refused(outcome.failure)
      store.run("insert into commands (key, result, at) values (?, ?, ?)", c.idem, JSON.stringify(reply), yield* clock.now)
      return reply
    })
    const ring = (now: number) => Effect.gen(function* () {
      for (const owner of def.hosts) {
        if (owner.clock === undefined) continue
        for (const { key } of store.rows<{ key: InstanceKey }>("select key from machine where area = ?", owner.module)) {
          const state = yield* inArea(owner, owner.lens.load(key))
          const by = yield* owner.self
          for (const event of owner.clock(state, now as never, now as never).events) yield* Effect.ignore(step(owner, key, event, by))
        }
      }
      store.run("insert into clock (area, key, last) values ('~kit', 'alarm', ?) on conflict (area, key) do update set last = excluded.last", now)
      return { kind: "ack" } satisfies Reply
    })
    const command = (c: Command): Effect.Effect<Reply> => {
      switch (c.kind) {
        case "tool": return runTool(c)
        case "alarm": return ring(c.now)
        default: return Effect.succeed({ kind: "ack" })
      }
    }
    const watch = (area: string, key: InstanceKey): Stream.Stream<Frame, { readonly kind: "Forbidden" }> => {
      const now = frameOf(area, key)
      const later = Stream.fromPubSub(published).pipe(
        Stream.filter((p) => p.area === area && p.key === key),
        Stream.map((p) => p.frame),
      )
      return now === undefined ? later : Stream.concat(Stream.make(now), later)
    }
    return { command, watch, pump: Effect.void } satisfies CellRuntime
  })
}

