// spec/identity/index.md, "Story: Close the organization"; spec/identity/index.md, "Story: Sign in and stay signed in"
import { Alert, Badge, Button, Card, CardTitle } from "@repo/ui"
import type { OrgId } from "@vc/kit"
import { useState } from "react"
import { Link } from "../../Link.tsx"
import { navigate } from "../../location.ts"
import { attempt } from "../../run.ts"
import { signOut, type Viewer } from "../../session.vibe"
import type { AppRuntime } from "../../shell/watches.ts"
import { to } from "../../shell/where.ts"
import { callTool } from "../../transport.vibe"

interface ClosedProps {
  readonly runtime: AppRuntime
  readonly viewer: Viewer
  readonly closedOrg?: OrgId
}

export function Closed({ runtime, viewer, closedOrg }: ClosedProps) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | undefined>(undefined)
  const targetOrg = closedOrg ?? viewer.orgs[0]?.id

  const restore = async () => {
    if (!targetOrg) return
    setBusy(true)
    setError(undefined)
    const outcome = await attempt(runtime, callTool("identity_restoreOrganization", { org: targetOrg }))
    setBusy(false)
    if (outcome.kind === "failed" || outcome.value.kind === "refused") {
      setError("Could not restore this organization. Try again or contact support.")
      return
    }
    setStatus("Organization restored.")
    navigate(to.org(targetOrg), { replace: true })
  }

  const leave = async () => {
    await runtime.runPromise(signOut())
    navigate("/signin?mode=in", { replace: true })
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 pt-4">
      <div className="flex flex-col gap-2">
        <Badge variant="warning" dot className="w-fit">Closed</Badge>
        <h1 className="text-2xl font-semibold tracking-tight">Your organizations are closed</h1>
      </div>
      {error ? <Alert variant="destructive">{error}</Alert> : null}
      {status ? <Alert variant="ok">{status}</Alert> : null}
      <Card>
        <CardTitle>Restore within 30 days</CardTitle>
        <p className="text-sm text-muted-foreground">
          Data, domains, and secrets are retained for 30 days after closing. You can restore an organization or start a new one.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {targetOrg ? (
            <Button disabled={busy} loading={busy} onClick={() => void restore()}>
              Restore organization
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link to="/start">Start a new organization</Link>
          </Button>
          <Button variant="ghost" onClick={() => void leave()}>
            Sign out
          </Button>
        </div>
      </Card>
    </div>
  )
}
