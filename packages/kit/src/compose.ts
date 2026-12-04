import { Layer } from "effect"
import type { AcceptRule, AnyArea, BoundTool, CellDef, CellKind, EmitRule, Endpoints, GenMachine, Host, NeedsOf, ToolHandler, ToolInstance, WireInstance } from "./kit.ts"
import { wholeState } from "./lens.vibe"

type AnyHost = AnyArea["hosts"][number]
type AnyListener = AnyArea["listens"][number]

const cellKinds: ReadonlyArray<CellKind> = ["org", "project", "thread", "container", "person", "cache", "platform"]

const listenerAreas = new WeakMap<AnyListener, string>()

/** @throws {never} */
export function listenerArea(listener: AnyListener): string | undefined {
  return listenerAreas.get(listener)
}

/** @throws {never} */
export function host<S, Ev extends { readonly type: string }, By, Proof, Detail = void, R = never>(
  gen: GenMachine<S, Ev, By, Proof>,
  options: Pick<Host<S, Ev, By, Proof, Detail, R>, "cell" | "self"> & Partial<Pick<Host<S, Ev, By, Proof, Detail, R>, "lens" | "clock" | "jobs" | "lease" | "redact">>,
): Host<S, Ev, By, Proof, Detail, R> {
  return {
    module: gen.module,
    cell: options.cell,
    lens: options.lens ?? (wholeState<S, Proof>(gen.decodeState, gen.initial) as unknown as Host<S, Ev, By, Proof, Detail, R>["lens"]),
    apply: gen.apply,
    decodeEvent: gen.decodeEvent,
    self: options.self,
    ...(options.clock === undefined ? {} : { clock: options.clock }),
    jobs: options.jobs ?? [],
    ...(options.lease === undefined ? {} : { lease: options.lease }),
    redact: options.redact ?? ((event) => event),
  }
}

/** @throws {never} */
export function emit<Proof, Detail, Msg>(
  wire: WireInstance & { readonly side: "Emit" },
  payload: EmitRule<Proof, Detail, Msg>["payload"],
  to: EmitRule<Proof, Detail, Msg>["to"],
): EmitRule<Proof, Detail, Msg> {
  return { wire, payload, to }
}

/** @throws {never} */
export function accept<Ev, By, Detail, Msg>(
  wire: WireInstance & { readonly side: "Accept" },
  decode: AcceptRule<Ev, By, Detail, Msg>["decode"],
  event: AcceptRule<Ev, By, Detail, Msg>["event"],
  sender: AcceptRule<Ev, By, Detail, Msg>["sender"],
): AcceptRule<Ev, By, Detail, Msg> {
  return { wire, decode, event, sender }
}

/** @throws {never} */
export function bindTools(
  instances: Readonly<Record<string, ToolInstance>>,
  inputs: Readonly<Record<string, BoundTool["input"]>>,
  handlers: Readonly<Record<string, ToolHandler<never, unknown>>>,
): ReadonlyArray<BoundTool> {
  return Object.keys(instances).map((name) => ({
    instance: instances[name],
    input: inputs[name],
    handler: handlers[name] as unknown as BoundTool["handler"],
  }))
}

const ownsHost = (area: AnyArea, kind: CellKind) => area.hosts.some((h: AnyHost) => h.cell === kind)

/** @throws {Error} */
export function cellsOf<const Areas extends ReadonlyArray<AnyArea>>(areas: Areas): { readonly [K in CellKind]: CellDef<K, NeedsOf<Areas[number]>> } {
  const listened = new Map<string, string>()
  for (const area of areas) {
    for (const listener of area.listens) {
      const other = listened.get(listener.type)
      if (other !== undefined) throw new Error(`the outside event ${listener.type} has two listeners: ${other} and ${area.name}`)
      listened.set(listener.type, area.name)
      listenerAreas.set(listener, area.name)
    }
  }
  const defOf = <K extends CellKind>(kind: K): CellDef<K, NeedsOf<Areas[number]>> => {
    const here = areas.filter((area) => ownsHost(area, kind))
    const modules = new Set(here.flatMap((area) => area.hosts.filter((h: AnyHost) => h.cell === kind).map((h: AnyHost) => h.module)))
    return {
      kind,
      hosts: here.flatMap((area) => area.hosts.filter((h: AnyHost) => h.cell === kind)),
      tools: here.flatMap((area) => area.tools),
      emits: areas.flatMap((area) => area.emits).filter((rule) => modules.has(rule.wire.from)),
      accepts: areas.flatMap((area) => area.accepts).filter((rule) => modules.has(rule.wire.to)),
      listens: here.flatMap((area) => area.listens),
    }
  }
  return Object.fromEntries(cellKinds.map((kind) => [kind, defOf(kind)])) as { readonly [K in CellKind]: CellDef<K, NeedsOf<Areas[number]>> }
}

/** @throws {never} */
export function providersOf<const Areas extends ReadonlyArray<AnyArea>>(
  areas: Areas,
  secrets: Readonly<Record<string, string>>,
  endpoints: Endpoints,
): Layer.Layer<NeedsOf<Areas[number]>> {
  const own = (area: AnyArea) => Object.fromEntries(area.secrets.flatMap((name) => (secrets[name] === undefined ? [] : [[name, secrets[name]] as const])))
  return Layer.mergeAll(Layer.empty, ...areas.map((area) => area.providers(own(area), endpoints))) as Layer.Layer<NeedsOf<Areas[number]>>
}
