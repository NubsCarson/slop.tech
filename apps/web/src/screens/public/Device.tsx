// spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it"; spec/handoff/index.md, "Story: Connect the agent I already use"
import { Alert, Button, Card, Input, Label, Skeleton } from "@repo/ui"
import type { IdemKey, OrgId, ProjectId, Reply, ThreadId, ToolError } from "@vc/kit"
import { Cause, Effect, Option, Stream } from "effect"
import { useState } from "react"
import { Icon } from "../../Icon.tsx"
import { useLive } from "../../live.ts"
import { type Kept, navigate } from "../../location.ts"
import { attempt, type Outcome } from "../../run.ts"
import { askOf, type CodeAsk, type Viewer } from "../../session.vibe"
import type { AppRuntime } from "../../shell/watches.ts"
import { dollars } from "../../money.ts"
import { trial } from "./catalog.ts"
import { isCode, safeBack } from "./code.ts"
import { confirmCode } from "./device.vibe"
import { Doors } from "./SignIn.tsx"

const wrong = "That code is wrong or expired. Run the command again."
const unreachable = "Could not reach slop.tech. Try again."
const unconfirmed = "slop.tech could not confirm the code just now. Try again."

type Known = Exclude<CodeAsk, { readonly kind: "unknown" }>

const asked = (code: string) =>
  Stream.fromEffect(askOf(code)).pipe(Stream.tapCause((cause) => Effect.logError("device code lookup failed", { cause: Cause.pretty(cause) })))

function Asks({ ask, name }: { readonly ask: Known; readonly name?: string }) {
  const person = name === undefined ? null : <strong className="whitespace-nowrap">{name}</strong>
  if (ask.kind === "pair") return <p><strong>{ask.computer}</strong> wants to run {ask.harness}{person ? <> for {person}</> : null}</p>
  return <p><strong>{ask.harness} on {ask.computer}</strong> wants to sign in{person ? <> as {person}</> : null}</p>
}

const normalize = (typed: string) => {
  const raw = typed.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8)
  return raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw
}

const frame = "mx-auto flex max-w-md flex-col gap-8 pt-2 sm:pt-12"
const codeText = "text-center font-mono text-4xl leading-none font-medium tracking-wide"

type Approval =
  | { readonly kind: "asking" }
  | { readonly kind: "busy" }
  | { readonly kind: "done" }
  | { readonly kind: "refused" }
  | { readonly kind: "failed"; readonly text: string }

const rejected = (why: ToolError | undefined) => why?.kind === "Rejected"

const errorOf = (cause: Cause.Cause<ToolError>) => (Cause.hasDies(cause) ? undefined : Option.getOrUndefined(Cause.findErrorOption(cause)))

const defaultProject = "prj_00000000000000000000000000" as ProjectId
const defaultThread = "thr_00000000000000000000000000" as ThreadId
const defaultOrg = "org_00000000000000000000000000" as OrgId

const confirmed = (code: string, idem: IdemKey, org: OrgId) =>
  confirmCode(code, idem, { org, project: defaultProject, thread: defaultThread }).pipe(
    Effect.tap((reply: Reply) => (reply.kind === "refused" && !rejected(reply.why) ? Effect.logError("device code confirm refused", { why: reply.why }) : Effect.void)),
    Effect.tapCause((cause) => (rejected(errorOf(cause)) ? Effect.void : Effect.logError("device code confirm failed", { cause: Cause.pretty(cause) }))),
  )

const settled = (outcome: Outcome<Reply, ToolError>): Approval => {
  if (outcome.kind === "ok") {
    if (outcome.value.kind !== "refused") return { kind: "done" }
    return rejected(outcome.value.why) ? { kind: "refused" } : { kind: "failed", text: unconfirmed }
  }
  if (rejected(outcome.error)) return { kind: "refused" }
  return { kind: "failed", text: outcome.error === undefined ? unreachable : unconfirmed }
}

interface DeviceProps {
  readonly runtime: AppRuntime
  readonly viewer: Viewer | undefined
  readonly code: string
  readonly back: string | null
  readonly kept: Kept
}

function Approve({ runtime, viewer, code, back, kept, ask }: DeviceProps & { readonly viewer: Viewer; readonly ask: Known }) {
  const [approval, setApproval] = useState<Approval>({ kind: "asking" })
  const [idem] = useState(() => crypto.randomUUID() as IdemKey)
  const leave = safeBack(back)
  const approve = async () => {
    setApproval({ kind: "busy" })
    const next = settled(await attempt(runtime, confirmed(code, idem, viewer.orgs[0]?.id ?? defaultOrg)))
    if (next.kind === "done" && leave) return navigate(leave, { kept })
    setApproval(next)
  }
  if (approval.kind === "done") {
    return (
      <p role="status" className="flex items-center gap-2"><Icon name="check" className="size-4 text-ok" />You can go back to your terminal.</p>
    )
  }
  return (
    <Card className="flex flex-col gap-6 p-6">
      <Asks ask={ask} name={viewer.name} />
      <div className={codeText}>{code}</div>
      {approval.kind === "refused" ? <Alert variant="destructive">{wrong}</Alert> : null}
      {approval.kind === "failed" ? <Alert variant="destructive">{approval.text}</Alert> : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => navigate(leave ?? `/${encodeURIComponent(viewer.orgs[0]?.id ?? "")}`)}>Cancel</Button>
        <Button disabled={approval.kind === "busy" || approval.kind === "refused"} onClick={() => void approve()}>Approve</Button>
      </div>
    </Card>
  )
}

export function Device(props: DeviceProps) {
  const { runtime, viewer, code } = props
  const ask = useLive(runtime, `ask/${code}`, () => asked(code))
  if (ask.kind === "waiting") return <div className={frame}><h1 className="text-2xl font-semibold tracking-tight">Confirm sign-in</h1><Skeleton className="h-40" /></div>
  if (ask.kind === "failed") return <Refusal text="This code could not be checked. Reload the page to try again." />
  if (ask.value.kind === "unknown") return <BadCode />
  return (
    <div className={frame}>
      <h1 className="text-2xl font-semibold tracking-tight">Confirm sign-in</h1>
      {viewer ? <Approve key={code} {...props} viewer={viewer} ask={ask.value} /> : (
        <>
          <Card className="flex flex-col gap-6 p-6">
            <Asks ask={ask.value} />
            <div className={codeText}>{code}</div>
          </Card>
          <Doors runtime={runtime} mode="in" passkey onEntered={() => undefined} />
          <p className="text-sm text-muted-foreground">New here? Continuing creates your account · {dollars(trial.cents)} of usage, {trial.days} days, no card</p>
        </>
      )}
    </div>
  )
}

function Refusal({ text }: { readonly text: string }) {
  return (
    <div className={frame}>
      <h1 className="text-2xl font-semibold tracking-tight">Confirm sign-in</h1>
      <Alert variant="destructive">{text}</Alert>
    </div>
  )
}

export function BadCode() {
  return <Refusal text={wrong} />
}

export function EnterCode({ back, kept }: { readonly back: string | null; readonly kept: Kept }) {
  const [typed, setTyped] = useState("")
  const [note, setNote] = useState(false)
  return (
    <div className={frame}>
      <h1 className="text-2xl font-semibold tracking-tight">Enter the code</h1>
      <Card asChild className="flex flex-col gap-4 p-6">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            const code = normalize(typed)
            setTyped(code)
            setNote(!isCode(code))
            if (!isCode(code)) return
            const query = new URLSearchParams({ code })
            const leave = safeBack(back)
            if (leave) query.set("back", leave)
            navigate(`/signin?${query}`, { kept })
          }}
        >
          <Label htmlFor="device-code">The code your terminal shows</Label>
          <Input
            id="device-code"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="XXXX-XXXX"
            maxLength={9}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={note || undefined}
            aria-describedby={note ? "device-note" : undefined}
            className="font-mono"
          />
          {note ? <span id="device-note" role="alert" className="text-sm text-destructive">{wrong}</span> : null}
          <Button type="submit" className="self-end">Continue</Button>
        </form>
      </Card>
    </div>
  )
}
