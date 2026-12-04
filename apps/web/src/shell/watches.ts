import type { InstanceKey, OrgId, PersonId, ProjectId, Transport } from "@vc/kit"
import { Cause, Effect, type ManagedRuntime, Option, Schema, Stream } from "effect"
import { Forbidden, MeterFrame, OrgFrame, PrdFrame, ProjectsFrame, RunningFrame, type Watch, WaitingFrame, watched } from "../frames.vibe"
import { useLive } from "../live.ts"
import type { AliasFacts } from "../routes.ts"
import type { Session } from "../session.vibe"

export type AppRuntime = ManagedRuntime.ManagedRuntime<Session | Transport, never>

const key = (value: string) => value as InstanceKey

export const orgOf = (org: OrgId) => ({ schema: OrgFrame, cell: { kind: "org", org }, area: "identity", key: key(org) }) satisfies Watch<OrgFrame>
export const projectsOf = (org: OrgId) => ({ schema: ProjectsFrame, cell: { kind: "org", org }, area: "projects", key: key(org) }) satisfies Watch<ProjectsFrame>
export const meterOf = (org: OrgId) => ({ schema: MeterFrame, cell: { kind: "org", org }, area: "billing", key: key("") }) satisfies Watch<MeterFrame>
export const waitingOf = (person: PersonId) => ({ schema: WaitingFrame, cell: { kind: "person", person }, area: "approvals", key: key(person) }) satisfies Watch<WaitingFrame>
export const runningOf = (org: OrgId, project: ProjectId) => ({ schema: RunningFrame, cell: { kind: "project", org, project }, area: "chat", key: key(project) }) satisfies Watch<RunningFrame>

export const prdOf = (org: OrgId, project: ProjectId) => ({ schema: PrdFrame, cell: { kind: "project", org, project }, area: "prd", key: key(project) }) satisfies Watch<PrdFrame>

const failure = (area: string, cause: Cause.Cause<unknown>) => {
  const error = Option.getOrUndefined(Cause.findErrorOption(cause))
  if (error instanceof Forbidden && !Cause.hasDies(cause)) return Effect.void
  if (Schema.isSchemaError(error) && !Cause.hasDies(cause)) return Effect.logError("frame does not match frames.vibe", { area, issue: error.message })
  return Effect.logError("watch failed", { area, cause: Cause.pretty(cause) })
}

const factsOf = <A>(watch: Watch<A>, facts: (frame: A) => AliasFacts, none: AliasFacts): Stream.Stream<AliasFacts, never, Transport> =>
  Stream.map(watched(watch), facts).pipe(
    Stream.catchCause((cause) => Stream.concat(Stream.fromEffectDrain(failure(watch.area, cause)), Stream.succeed(none))),
  )

export const sectionFacts = (org: OrgId, project: ProjectId) => factsOf(prdOf(org, project), (frame) => ({ sections: frame.sections }), { sections: [] })

export const runningFacts = (org: OrgId, project: ProjectId) => factsOf(runningOf(org, project), (frame) => ({ running: frame.running }), { running: [] })

export const useFrame = <A>(runtime: AppRuntime, watch: Watch<A>) =>
  useLive(runtime, `${JSON.stringify(watch.cell)}/${watch.area}/${watch.key}`, () => watched(watch))
