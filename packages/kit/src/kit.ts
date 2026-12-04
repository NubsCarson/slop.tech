/* eslint-disable @typescript-eslint/no-explicit-any -- the frozen kit interfaces type hosts, rules and tool inputs existentially */
import { Context, type Effect, type Layer, type ManagedRuntime, type Schema, type Stream } from "effect"

const notImplemented = (): never => {
  throw new Error("not implemented")
}

type Brand<T, B extends string> = T & { readonly __brand: B }
export type OrgId = Brand<string, "OrgId">
export type ProjectId = Brand<string, "ProjectId">
export type ThreadId = Brand<string, "ThreadId">
export type ContainerId = Brand<string, "ContainerId">
export type PersonId = Brand<string, "PersonId">
export type RunId = Brand<string, "RunId">
export type AskId = Brand<string, "AskId">
export type LeaseId = Brand<string, "LeaseId">
export type Instant = Brand<number, "Instant">
export type InstanceKey = Brand<string, "InstanceKey">
export type IdemKey = Brand<string, "IdemKey">

export type CellRef =
  | { readonly kind: "org"; readonly org: OrgId }
  | { readonly kind: "project"; readonly org: OrgId; readonly project: ProjectId }
  | { readonly kind: "thread"; readonly org: OrgId; readonly project: ProjectId; readonly thread: ThreadId }
  | { readonly kind: "container"; readonly org: OrgId; readonly project: ProjectId; readonly container: ContainerId }
  | { readonly kind: "person"; readonly person: PersonId }
  | { readonly kind: "cache"; readonly scope: OrgId | "public" }
  | { readonly kind: "platform" }
export type CellKind = CellRef["kind"]

export const cellName: (ref: CellRef) => string = notImplemented
export const parseCellName: (name: string) => CellRef | undefined = notImplemented
export const ids: { readonly parse: <B extends string>(brand: B, input: unknown) => Brand<string, B> | undefined; readonly make: <B extends string>(brand: B) => Brand<string, B> } = { parse: notImplemented, make: notImplemented }

export type Channel = "web" | "push" | "telegram" | "email"
export type ServiceName = "scheduler" | "platform" | "repo" | "checks" | "sweeper"
export type AgentClient = "claude-code" | "codex" | "antigravity" | "grok-build" | "muse" | "vibecloud-cli" | "hosted-connector"

export type Principal =
  | { readonly kind: "person"; readonly person: PersonId; readonly via: Channel; readonly passkeyAt?: Instant }
  | { readonly kind: "agent"; readonly person: PersonId; readonly client: AgentClient; readonly scopes: ReadonlySet<string> }
  | { readonly kind: "reviewer"; readonly link: string; readonly name?: string }
  | { readonly kind: "run"; readonly org: OrgId; readonly project: ProjectId; readonly container: ContainerId; readonly lease: LeaseId; readonly trusted: boolean }
  | { readonly kind: "service"; readonly service: ServiceName; readonly cause: LogPosition }
  | { readonly kind: "staff"; readonly person: PersonId }

declare const verified: unique symbol
export type Verified<P extends Principal = Principal> = P & { readonly [verified]: true }

export type Evidence =
  | { readonly kind: "session"; readonly person: PersonId; readonly via: Channel; readonly passkeyAt?: Instant }
  | { readonly kind: "oauth"; readonly person: PersonId; readonly client: AgentClient; readonly scopes: ReadonlySet<string> }
  | { readonly kind: "review"; readonly link: string; readonly name?: string }
  | { readonly kind: "runToken"; readonly org: OrgId; readonly project: ProjectId; readonly container: ContainerId; readonly lease: LeaseId; readonly trusted: boolean }
  | { readonly kind: "delivered"; readonly service: ServiceName; readonly cause: LogPosition }
  | { readonly kind: "access"; readonly person: PersonId }
export const verifiedFrom: (evidence: Evidence) => Verified = notImplemented

export interface Acting {
  readonly principal: Verified
  readonly org?: OrgId
  readonly role?: "Owner" | "Admin" | "Developer" | "Billing" | "Reviewer" | "Staff"
}

export interface LogPosition { readonly cell: CellRef; readonly area: string; readonly key: InstanceKey; readonly seq: number }

export interface SqlDriver {
  readonly rows: <R>(sql: string, ...binds: ReadonlyArray<SqlValue>) => ReadonlyArray<R>
  readonly run: (sql: string, ...binds: ReadonlyArray<SqlValue>) => void
  readonly transaction: <A>(body: () => A) => A
  readonly setAlarm: (at: Instant | undefined) => void
}
export type SqlValue = string | number | null | Uint8Array

export const cellSchema = [
  "create table machine (area text, key text, state text not null, seq integer not null, primary key (area, key))",
  "create table row (area text, kind text, id text, body text not null, primary key (area, kind, id))",
  "create table log (area text, key text, seq integer, event text, by text, at integer, cause text, primary key (area, key, seq))",
  "create table outbox (id text primary key, kind text, target text, body text, due integer, attempts integer default 0)",
  "create table inbox (id text primary key, at integer)",
  "create table commands (key text primary key, result text, at integer)",
  "create table clock (area text, key text, last integer, primary key (area, key))",
  "create table lease (id text primary key, holder text, until integer, epoch integer)",
] as const

export interface Lens<S, Proof, Detail> {
  readonly load: (key: InstanceKey) => Effect.Effect<S, never, CellStore>
  readonly write: (key: InstanceKey, accepted: Proof, detail: Detail) => Effect.Effect<void, never, CellStore>
  readonly rows?: (key: InstanceKey) => Effect.Effect<ReadonlyArray<unknown>, never, CellStore>
}

export const wholeState: <S, Proof>(decodeState: (raw: unknown) => Effect.Effect<S, unknown>, initial: S) => Lens<S, Proof, void> = notImplemented

export const lifted: <S, Shared, Own, Proof>(defs: {
  readonly view: (shared: Shared, own: Own) => S
  readonly split: (state: S) => { readonly shared: Shared; readonly own: Own }
  readonly decodeShared: (raw: unknown) => Effect.Effect<Shared, unknown>
  readonly decodeOwn: (raw: unknown) => Effect.Effect<Own, unknown>
  readonly initial: S
}) => Lens<S, Proof, void> = notImplemented

export interface WireInstance {
  readonly name: string
  readonly side: "Emit" | "Accept"
  readonly from: string
  readonly after: ReadonlyArray<string>
  readonly to: string
  readonly does: string
  readonly as: string
  readonly onRefused: "Drop" | "Absorb" | "Alert"
}

export interface EmitRule<Proof, Detail, Msg> {
  readonly wire: WireInstance & { readonly side: "Emit" }
  readonly payload: (accepted: Proof, before: unknown, detail: Detail, key: InstanceKey) => Msg | undefined
  readonly to: (msg: Msg, from: CellRef) => { readonly cell: CellRef; readonly key: InstanceKey }
}
export const emit: <Proof, Detail, Msg>(
  wire: WireInstance & { readonly side: "Emit" },
  payload: EmitRule<Proof, Detail, Msg>["payload"],
  to: EmitRule<Proof, Detail, Msg>["to"],
) => EmitRule<Proof, Detail, Msg> = notImplemented

export interface AcceptRule<Ev, By, Detail, Msg> {
  readonly wire: WireInstance & { readonly side: "Accept" }
  readonly decode: Schema.Schema<Msg>
  readonly event: (msg: Msg) => { readonly event: Ev; readonly detail: Detail }
  readonly sender: (delivered: Verified<Extract<Principal, { kind: "service" }>>) => Effect.Effect<By>
}
export const accept: <Ev, By, Detail, Msg>(
  wire: WireInstance & { readonly side: "Accept" },
  decode: Schema.Schema<Msg>,
  event: AcceptRule<Ev, By, Detail, Msg>["event"],
  sender: AcceptRule<Ev, By, Detail, Msg>["sender"],
) => AcceptRule<Ev, By, Detail, Msg> = notImplemented

export interface Listener<Ev, By, Detail, Outside> {
  readonly type: string
  readonly decode: Schema.Schema<Outside>
  readonly event: (o: Outside) => ReadonlyArray<{ readonly event: Ev; readonly detail: Detail }>
  readonly sender: (delivered: Verified<Extract<Principal, { kind: "service" }>>) => Effect.Effect<By>
}

export type Surface = "Web" | "Agent" | "Cli" | "Reply"

export interface ToolInstance {
  readonly name: string
  readonly fullName: string
  readonly does: { readonly tag: "Sends"; readonly value: string } | { readonly tag: "Reads" } | { readonly tag: "Unmodeled"; readonly value: string }
  readonly as: ReadonlyArray<string>
  readonly needs: string
  readonly surfaces: ReadonlyArray<Surface>
  readonly stepUp: "NoStepUp" | "Passkey"
}

export interface ToolHandler<Input, Out> {
  readonly at: (input: Input) => { readonly cell: CellRef; readonly key: InstanceKey }
  readonly run: (acting: Acting, input: Input, send: SendIn) => Effect.Effect<Out, ToolError>
}
export type SendIn = <Ev, By>(key: InstanceKey, event: Ev, by: By, detail?: unknown) => Effect.Effect<{ readonly before: unknown; readonly after: unknown }, ToolError>

export interface BoundTool<Input = unknown, Out = unknown> {
  readonly instance: ToolInstance
  readonly input: Schema.Schema<Input>
  readonly handler: ToolHandler<Input, Out>
}

export const bindTools: <
  Instances extends Record<string, ToolInstance>,
  Inputs extends { readonly [K in keyof Instances]: Schema.Schema<any> },
>(
  instances: Instances,
  inputs: Inputs,
  handlers: { readonly [K in keyof Instances]: ToolHandler<Schema.Schema.Type<Inputs[K]>, unknown> },
) => ReadonlyArray<BoundTool> = notImplemented

export type ToolError =
  | { readonly kind: "Rejected"; readonly event: string }
  | { readonly kind: "NotAnInput"; readonly issues: string }
  | { readonly kind: "NotPermitted"; readonly needs: string }
  | { readonly kind: "NoLease" }
  | { readonly kind: "NeedsBrowser"; readonly url: string }

export interface Host<S, Ev extends { readonly type: string }, By, Proof, Detail> {
  readonly module: string
  readonly cell: CellKind
  readonly lens: Lens<S, Proof, Detail>
  readonly apply: (current: S, event: Ev, by: By) => Effect.Effect<Proof, { readonly kind: "Rejected" }>
  readonly decodeEvent: (raw: unknown) => Effect.Effect<Ev, unknown>
  readonly self: Effect.Effect<By>
  readonly clock?: (state: S, last: Instant, now: Instant) => { readonly events: ReadonlyArray<Ev>; readonly next?: Instant }
  readonly jobs: ReadonlyArray<{
    readonly name: string
    readonly when: (accepted: Proof, event: Ev) => boolean
    readonly perform: (key: InstanceKey, accepted: Proof, idem: IdemKey) => Effect.Effect<ReadonlyArray<Ev>, { readonly retryable: boolean }, any>
  }>
  readonly lease?: { readonly gated: ReadonlyArray<Ev["type"]>; readonly onEnd: (state: S) => ReadonlyArray<Ev> }
  readonly redact: (event: Ev) => Ev
}

export interface GenMachine<S, Ev, By, Proof> {
  readonly module: string
  readonly initial: S
  readonly apply: (current: S, event: Ev, by: By) => Effect.Effect<Proof, { readonly kind: "Rejected" }>
  readonly decodeEvent: (raw: unknown) => Effect.Effect<Ev, unknown>
  readonly decodeState: (raw: unknown) => Effect.Effect<S, unknown>
}

export const host: <S, Ev extends { readonly type: string }, By, Proof, Detail = void>(
  gen: GenMachine<S, Ev, By, Proof>,
  options: Pick<Host<S, Ev, By, Proof, Detail>, "cell" | "self"> & Partial<Pick<Host<S, Ev, By, Proof, Detail>, "lens" | "clock" | "jobs" | "lease" | "redact">>,
) => Host<S, Ev, By, Proof, Detail> = notImplemented

export interface AreaModule<Name extends string> {
  readonly name: Name
  readonly hosts: ReadonlyArray<Host<any, any, any, any, any>>
  readonly tools: ReadonlyArray<BoundTool>
  readonly emits: ReadonlyArray<EmitRule<any, any, any>>
  readonly accepts: ReadonlyArray<AcceptRule<any, any, any, any>>
  readonly listens: ReadonlyArray<Listener<any, any, any, any>>
  readonly webhooks: ReadonlyArray<{ readonly vendor: string; readonly verify: (headers: Headers, body: Uint8Array) => Effect.Effect<ReadonlyArray<{ readonly cell: CellRef; readonly type: string; readonly body: unknown }>, { readonly kind: "Unsigned" }> }>
  readonly secrets: ReadonlyArray<string>
  readonly providers: (secrets: Readonly<Record<string, string>>, endpoints: Endpoints) => Layer.Any
}
export const defineArea = <Name extends string>(area: AreaModule<Name>): AreaModule<Name> => area

export interface Endpoints {
  readonly stripe: string; readonly boat: string; readonly artifacts: string; readonly github: string
  readonly cloudflare: string; readonly railway: string; readonly telegram: string; readonly webpush: string
  readonly appstore: string; readonly play: string; readonly runners: string; readonly devices: string
  readonly harness: string; readonly oauth: string; readonly clock: string
}

export interface CellDef<K extends CellKind> {
  readonly kind: K
  readonly hosts: ReadonlyArray<Host<any, any, any, any, any>>
  readonly tools: ReadonlyArray<BoundTool>
  readonly emits: ReadonlyArray<EmitRule<any, any, any>>
  readonly accepts: ReadonlyArray<AcceptRule<any, any, any, any>>
  readonly listens: ReadonlyArray<Listener<any, any, any, any>>
}
export const cellsOf: (areas: ReadonlyArray<AreaModule<string>>) => { readonly [K in CellKind]: CellDef<K> } = notImplemented

export type Command =
  | { readonly kind: "tool"; readonly tool: string; readonly acting: Acting; readonly input: unknown; readonly idem: IdemKey }
  | { readonly kind: "signal"; readonly signal: Signal }
  | { readonly kind: "outside"; readonly type: string; readonly body: unknown; readonly id: string }
  | { readonly kind: "alarm"; readonly now: Instant }
  | { readonly kind: "jobDone"; readonly job: string; readonly events: ReadonlyArray<unknown> }

export interface Signal {
  readonly id: string
  readonly from: CellRef
  readonly to: CellRef
  readonly key: InstanceKey
  readonly body:
    | { readonly kind: "wire"; readonly wire: string; readonly msg: unknown }
    | { readonly kind: "ask"; readonly lease: LeaseId; readonly project: ProjectId }
    | { readonly kind: "grant"; readonly lease: LeaseId; readonly until: Instant; readonly epoch: number }
    | { readonly kind: "refuse"; readonly lease: LeaseId; readonly epoch: number }
    | { readonly kind: "permit"; readonly bucket: "boatStart" | "cloudflare"; readonly job: string }
    | { readonly kind: "permitted" | "deferred"; readonly job: string; readonly until?: Instant }
  readonly cause: LogPosition
}

export type Reply =
  | { readonly kind: "done"; readonly value: unknown; readonly before?: unknown; readonly after?: unknown; readonly seq: number }
  | { readonly kind: "refused"; readonly why: ToolError }
  | { readonly kind: "ack" }

export interface CellRuntime {
  readonly command: (c: Command) => Effect.Effect<Reply>
  readonly watch: (area: string, key: InstanceKey, viewer: Acting) => Stream.Stream<Frame, { readonly kind: "Forbidden" }>
  readonly pump: Effect.Effect<void>
}
export type Frame = { readonly seq: number; readonly state: unknown; readonly rows?: ReadonlyArray<unknown> }

export interface CourierShape {
  readonly deliver: (signal: Signal) => Effect.Effect<Reply, { readonly kind: "Unreachable" }>
}
export const Courier: Context.Service<"Courier", CourierShape> = Context.Service<"Courier", CourierShape>("vc/Courier")
export const CellStore: Context.Service<"CellStore", SqlDriver> = Context.Service<"CellStore", SqlDriver>("vc/CellStore")
export type CellStore = "CellStore"

export const serveCell: <K extends CellKind>(def: CellDef<K>, ref: Extract<CellRef, { kind: K }>, policy: Policies) => Effect.Effect<CellRuntime, never, CellStore | Courier | Clock> = notImplemented

export interface Policies {
  readonly lease: {
    readonly quantumMs: number
    readonly renewAtFraction: number
    readonly mayWork: (read: (area: string, key: InstanceKey) => Effect.Effect<unknown>, project: ProjectId) => Effect.Effect<boolean>
  }
  readonly permits: {
    readonly buckets: Readonly<Record<"boatStart" | "cloudflare", { readonly capacity: number; readonly refillPerMs: number }>>
  }
}

export interface ClockShape { readonly now: Effect.Effect<Instant> }
export const Clock: Context.Service<"Clock", ClockShape> = Context.Service<"Clock", ClockShape>("vc/Clock")
export type Clock = "Clock"
export type Courier = "Courier"

export interface TransportShape {
  readonly tool: (fullName: string, input: unknown, idem: IdemKey) => Effect.Effect<Reply, ToolError>
  readonly watch: (cell: CellRef, area: string, key: InstanceKey) => Stream.Stream<Frame, { readonly kind: "Forbidden" }>
}
export const Transport: Context.Service<"Transport", TransportShape> = Context.Service<"Transport", TransportShape>("vc/Transport")
export type Transport = "Transport"

export const remoteMachine: <S, Ev extends { readonly type: string }, By, Proof, MachineId, MachineShape>(args: {
  readonly tag: Context.Key<MachineId, MachineShape>
  readonly cell: CellRef
  readonly area: string
  readonly key: InstanceKey
  readonly decodeState: (raw: unknown) => Effect.Effect<S, unknown>
  readonly apply: (current: S, event: Ev, by: By) => Effect.Effect<Proof, unknown>
  readonly toolFor: (event: Ev) => string
}) => Layer.Layer<MachineId, never, Transport> = notImplemented

export const useTool: <T extends BoundTool>(runtime: ManagedRuntime.ManagedRuntime<"Transport", never>, tool: T) =>
  T["instance"]["stepUp"] extends "Passkey" ? { readonly open: () => void } : { readonly run: (input: Schema.Schema.Type<T["input"]>) => Promise<Reply> } = notImplemented
