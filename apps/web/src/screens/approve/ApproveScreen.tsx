// spec/approvals/index.md, "Story: Step up for anything risky"; spec/approvals/index.md, "Story: Answer from anywhere"
import { Alert, Badge, Button, Card, CardTitle, EmptyState } from "@repo/ui"
import { type AskId, resumeAsk } from "@vc/kit"
import { Effect, Schema, Stream } from "effect"
import { useState } from "react"
import { useLive } from "../../live.ts"
import { usd } from "../../money.ts"
import { attempt } from "../../run.ts"
import { requestPasskeyAssertion } from "../../shell/browser.ts"
import type { AppRuntime } from "../../shell/watches.ts"
import { callTool } from "../../transport.vibe"

const AskSchema = Schema.Struct({
  title: Schema.String,
  shown: Schema.Array(Schema.Struct({ label: Schema.String, value: Schema.String })),
  costCents: Schema.optional(Schema.Number),
  risk: Schema.Literals(["low", "high"]),
  state: Schema.Literals(["pending", "approved", "denied", "expired"]),
  challenge: Schema.String,
  rpId: Schema.optional(Schema.String),
})

type AskView = Schema.Schema.Type<typeof AskSchema>
type Loaded = { readonly kind: "ask"; readonly ask: AskView } | { readonly kind: "gone" }

const gone: Loaded = { kind: "gone" }

const loadAsk = (ask: string) =>
  Stream.fromEffect(
    callTool("approvals_readPending", { ask }).pipe(
      Effect.flatMap((reply) =>
        reply.kind === "done"
          ? Effect.map(Schema.decodeUnknownEffect(AskSchema)(reply.value), (view): Loaded => ({ kind: "ask", ask: view }))
          : Effect.succeed(gone),
      ),
      Effect.catch(() => Effect.succeed(gone)),
    ),
  )

const fromBase64Url = (encoded: string): ArrayBuffer => {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (encoded.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

const toBase64Url = (buffer: ArrayBuffer): string => {
  let binary = ""
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

const assertionOf = (credential: PublicKeyCredential) => {
  const response = credential.response as AuthenticatorAssertionResponse
  return {
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    response: {
      authenticatorData: toBase64Url(response.authenticatorData),
      clientDataJSON: toBase64Url(response.clientDataJSON),
      signature: toBase64Url(response.signature),
      userHandle: response.userHandle ? toBase64Url(response.userHandle) : null,
    },
  }
}

const stateWords = { approved: "Already approved", denied: "Already declined", expired: "This ask has expired" } as const

function AskBody({ runtime, ask, view }: { readonly runtime: AppRuntime; readonly ask: string; readonly view: AskView }) {
  const [state, setState] = useState(view.state)
  const [note, setNote] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState(false)

  const approve = async () => {
    setBusy(true)
    setNote(undefined)
    const credential = await requestPasskeyAssertion({ publicKey: { challenge: fromBase64Url(view.challenge), rpId: view.rpId, userVerification: "required" } }).catch(() => null)
    if (credential === null || !("rawId" in credential)) {
      setBusy(false)
      setNote("No passkey was presented. Nothing was approved.")
      return
    }
    const outcome = await attempt(runtime, callTool("approvals_approve", { ask, verdict: "approve", assertion: assertionOf(credential as PublicKeyCredential) }))
    if (outcome.kind === "failed" || outcome.value.kind !== "done") {
      setBusy(false)
      setNote("The passkey was not accepted. Nothing was approved.")
      return
    }
    await resumeAsk(runtime, ask as AskId)
    setBusy(false)
    setState("approved")
  }

  const deny = async () => {
    setBusy(true)
    const outcome = await attempt(runtime, callTool("approvals_refuse", { ask, verdict: "deny" }))
    setBusy(false)
    if (outcome.kind === "ok" && outcome.value.kind === "done") setState("denied")
    else setNote("That did not go through. Try again.")
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <h1 className="text-xl font-semibold tracking-tight">{view.title}</h1>
      <Card className="gap-0 p-0">
        <dl aria-label="What will happen" className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4">
          {view.shown.map((row) => (
            <div key={row.label} className="col-span-2 grid grid-cols-subgrid border-t border-border px-4 py-2.5 text-sm first:border-t-0">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="truncate font-medium">{row.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <div className="flex flex-wrap items-center gap-2">
        {view.costCents !== undefined ? <Badge variant="info">{usd(view.costCents)}</Badge> : null}
        <Badge variant={view.risk === "high" ? "danger" : "neutral"} dot>{view.risk === "high" ? "Hard to undo" : "Can be undone"}</Badge>
      </div>
      {note ? <Alert variant="destructive">{note}</Alert> : null}
      {state === "pending" ? (
        <div className="flex flex-col gap-2">
          <Button size="lg" disabled={busy} loading={busy} onClick={() => void approve()}>Approve with passkey</Button>
          <Button variant="ghost" disabled={busy} onClick={() => void deny()}>Decline</Button>
        </div>
      ) : state === "approved" ? (
        <Alert variant="ok">Approved. You can close this page.</Alert>
      ) : (
        <Alert variant="warn">{stateWords[state]}</Alert>
      )}
    </div>
  )
}

export function ApproveScreen({ runtime, ask }: { readonly runtime: AppRuntime; readonly ask: string }) {
  const loaded = useLive(runtime, `approve/${ask}`, () => loadAsk(ask))
  if (loaded.kind === "waiting") {
    return (
      <>
        <h1 className="sr-only">Approve</h1>
        <EmptyState title="Opening the approval" />
      </>
    )
  }
  if (loaded.kind === "failed" || loaded.value.kind === "gone") {
    return (
      <Card className="mx-auto max-w-md gap-2">
        <h1 className="sr-only">Approve</h1>
        <CardTitle>Nothing to approve</CardTitle>
        <p className="text-sm text-muted-foreground">This ask was settled, expired, or belongs to someone else.</p>
      </Card>
    )
  }
  return <AskBody runtime={runtime} ask={ask} view={loaded.value.ask} />
}
