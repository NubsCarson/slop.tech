// spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it"; spec/handoff/index.md, "Story: Connect the agent I already use"
import { Alert, Button, Card, Input, Label } from "@repo/ui"
import type { IdemKey } from "@vc/kit"
import { useState } from "react"
import { Icon } from "../../Icon.tsx"
import { type Kept, navigate } from "../../location.ts"
import { attempt } from "../../run.ts"
import type { Viewer } from "../../session.vibe"
import type { AppRuntime } from "../../shell/watches.ts"
import { dollars } from "../../money.ts"
import { isVendor, trial, vendors } from "./catalog.ts"
import { isCode, safeBack } from "./code.ts"
import { confirmCode } from "./device.vibe"
import { Doors } from "./SignIn.tsx"

const wrong = "That code is wrong or expired. Run the command again."
const harnessOf = (agent: string | null) => (isVendor(agent) ? vendors[agent].harness : "Your agent")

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

interface DeviceProps {
  readonly runtime: AppRuntime
  readonly viewer: Viewer | undefined
  readonly code: string
  readonly agent: string | null
  readonly back: string | null
  readonly kept: Kept
}

function Approve({ runtime, viewer, code, agent, back, kept }: DeviceProps & { readonly viewer: Viewer }) {
  const [approval, setApproval] = useState<Approval>({ kind: "asking" })
  const harness = harnessOf(agent)
  const leave = safeBack(back)
  const approve = async () => {
    setApproval({ kind: "busy" })
    const outcome = await attempt(runtime, confirmCode(code, crypto.randomUUID() as IdemKey))
    if (outcome.kind === "ok" && outcome.value.kind !== "refused") return leave ? navigate(leave, { kept }) : setApproval({ kind: "done" })
    setApproval({ kind: "refused" })
  }
  if (approval.kind === "done") {
    return (
      <p role="status" className="flex items-center gap-2"><Icon name="check" className="size-4 text-ok" />You can go back to your terminal.</p>
    )
  }
  return (
    <Card className="flex flex-col gap-6 p-6">
      <p><strong>{harness}</strong> wants to sign in as <strong className="whitespace-nowrap">{viewer.name}</strong></p>
      <div className={codeText}>{code}</div>
      {approval.kind === "refused" ? <Alert variant="destructive">{wrong}</Alert> : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => navigate(leave ?? `/${encodeURIComponent(viewer.orgs[0]?.id ?? "")}`)}>Cancel</Button>
        <Button disabled={approval.kind !== "asking"} onClick={() => void approve()}>Approve</Button>
      </div>
    </Card>
  )
}

export function Device(props: DeviceProps) {
  const { runtime, viewer, code, agent } = props
  return (
    <div className={frame}>
      <h1 className="text-2xl font-semibold tracking-tight">Confirm sign-in</h1>
      {viewer ? <Approve key={code} {...props} viewer={viewer} /> : (
        <>
          <Card className="flex flex-col gap-6 p-6">
            <p><strong>{harnessOf(agent)}</strong> wants to sign in</p>
            <div className={codeText}>{code}</div>
          </Card>
          <Doors runtime={runtime} mode="in" passkey onEntered={() => undefined} />
          <p className="text-sm text-muted-foreground">New here? Continuing creates your account · {dollars(trial.cents)} of usage, {trial.days} days, no card</p>
        </>
      )}
    </div>
  )
}

export function BadCode() {
  return (
    <div className={frame}>
      <h1 className="text-2xl font-semibold tracking-tight">Confirm sign-in</h1>
      <Alert variant="destructive">{wrong}</Alert>
    </div>
  )
}

export function EnterCode({ agent, back, kept }: { readonly agent: string | null; readonly back: string | null; readonly kept: Kept }) {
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
            if (isVendor(agent)) query.set("agent", agent)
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
