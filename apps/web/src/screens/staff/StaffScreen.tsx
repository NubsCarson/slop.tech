// spec/identity/index.md, "Story: Suspend an organization"; spec/identity/index.md, "Story: Answer a support question"; spec/keys/index.md, "Story: Issue and revoke keys"; spec/containers/index.md, "Story: Clean up after me"
import {
  Alert,
  Badge,
  Button,
  Card,
  CardFooter,
  CardTitle,
  CopyButton,
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  Select,
  SelectOption,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from "@repo/ui"
import type { InstanceKey, OrgId } from "@vc/kit"
import { Schema } from "effect"
import { useState } from "react"
import type { Watch } from "../../frames.vibe"
import { navigate } from "../../location.ts"
import { agoText, dollars, usd } from "../../money.ts"
import { attempt } from "../../run.ts"
import type { Self } from "../../shell/Account.tsx"
import { useFrame, valueOf } from "../../shell/watches.ts"
import { to } from "../../shell/where.ts"
import { callTool } from "../../transport.vibe"

const TenantSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  plan: Schema.String,
  builders: Schema.Number,
  revenueCents: Schema.Number,
  costCents: Schema.Number,
  containers: Schema.Number,
  suspended: Schema.Boolean,
  suspendReason: Schema.optional(Schema.String),
})

const StaffKeySchema = Schema.Struct({
  code: Schema.String,
  label: Schema.String,
  kind: Schema.Literals(["percent", "unlimited"]),
  percent: Schema.optional(Schema.Number),
  capCents: Schema.optional(Schema.Number),
  uses: Schema.Number,
  limit: Schema.Number,
  expires: Schema.String,
  state: Schema.Literals(["active", "revoked"]),
})

const OrphanSchema = Schema.Struct({
  id: Schema.String,
  what: Schema.String,
  via: Schema.String,
  hours: Schema.Number,
  cents: Schema.Number,
})

const StaffFrameSchema = Schema.Struct({
  month: Schema.String,
  tenants: Schema.Array(TenantSchema),
  keys: Schema.Array(StaffKeySchema),
  orphans: Schema.Array(OrphanSchema),
  sweptToday: Schema.Array(Schema.Struct({ label: Schema.String, count: Schema.Number })),
})

type TenantRow = Schema.Schema.Type<typeof TenantSchema>
type StaffKeyRow = Schema.Schema.Type<typeof StaffKeySchema>
type OrphanRow = Schema.Schema.Type<typeof OrphanSchema>
type StaffFrame = Schema.Schema.Type<typeof StaffFrameSchema>
type StaffRun = (tool: string, input: Record<string, unknown>, message: string, after?: () => void) => Promise<void>

const staffOf = (org: OrgId): Watch<StaffFrame> => ({
  schema: StaffFrameSchema,
  cell: { kind: "org", org },
  area: "keys",
  key: "staff" as InstanceKey,
})

const sections = [["organizations", "Organizations"], ["keys", "Keys"], ["cleanup", "Cleanup"]] as const
const fallback: StaffFrame = { month: "This month", tenants: [], keys: [], orphans: [], sweptToday: [] }

function OrganizationsTab({
  frame,
  suspended,
  supportOrg,
  onOpenSupport,
  onCloseSupport,
  onAskSuspend,
  onReinstate,
  busy,
}: {
  readonly frame: StaffFrame
  readonly suspended: Readonly<Record<string, boolean>>
  readonly supportOrg: TenantRow | undefined
  readonly onOpenSupport: (org: TenantRow) => void
  readonly onCloseSupport: () => void
  readonly onAskSuspend: (org: TenantRow) => void
  readonly onReinstate: (org: TenantRow) => void
  readonly busy: boolean
}) {
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  const rows = frame.tenants
    .map((t) => ({ ...t, suspended: suspended[t.id] ?? t.suspended }))
    .filter((t) => !needle || t.name.toLowerCase().includes(needle) || t.id.toLowerCase().includes(needle))
    .sort((a, b) => (a.revenueCents - a.costCents) - (b.revenueCents - b.costCents))
  const totalRevenue = rows.reduce((sum, t) => sum + t.revenueCents, 0)
  const totalCost = rows.reduce((sum, t) => sum + t.costCents, 0)
  const totalMargin = totalRevenue - totalCost

  if (supportOrg) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="info">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Support view · read-only for {supportOrg.name} (logged to organization Activity)</span>
            <Button size="sm" variant="ghost" onClick={onCloseSupport}>Close support view</Button>
          </div>
        </Alert>
        <Card className="gap-2">
          <CardTitle>{supportOrg.name}</CardTitle>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Plan</dt><dd>{supportOrg.plan}</dd>
            <dt className="text-muted-foreground">Builders</dt><dd className="tabular-nums">{supportOrg.builders}</dd>
            <dt className="text-muted-foreground">Machines awake</dt><dd className="tabular-nums">{supportOrg.suspended ? 0 : supportOrg.containers}</dd>
            <dt className="text-muted-foreground">Revenue / Cost</dt><dd className="tabular-nums">{usd(supportOrg.revenueCents)} / {usd(supportOrg.costCents)}</dd>
          </dl>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>
          <span className="text-muted-foreground">{frame.month}</span> · Revenue {usd(totalRevenue)} · Cost {usd(totalCost)} · Margin <strong className={totalMargin < 0 ? "text-destructive" : "text-ok"}>{usd(totalMargin)}</strong>
        </span>
        <span className="text-xs text-muted-foreground">Lowest margin first</span>
      </div>
      <Input aria-label="Find an organization" placeholder="Find an organization" value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-xs" />
      {rows.length === 0 ? (
        <EmptyState title="No matching organizations" />
      ) : (
        <Card className="p-0">
          <Table aria-label="Organizations margin table">
            <TableHeader>
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead className="text-right">Builders</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead className="text-right">Margin</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((t) => {
                const margin = t.revenueCents - t.costCents
                return (
                  <TableRow key={t.id}>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">{t.name}</span>
                        <span className="text-xs text-muted-foreground">{t.suspended ? "Suspended" : t.plan}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{t.builders}</TableCell>
                    <TableCell className="text-right tabular-nums">{usd(t.revenueCents)}</TableCell>
                    <TableCell className="text-right tabular-nums">{usd(t.costCents)}</TableCell>
                    <TableCell className={margin < 0 ? "text-right font-medium text-destructive tabular-nums" : "text-right tabular-nums"}>{usd(margin)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => onOpenSupport(t)}>Open read-only</Button>
                        {t.suspended ? (
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onReinstate(t)}>Reinstate</Button>
                        ) : (
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAskSuspend(t)}>Suspend</Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}

function KeysTab({
  keys,
  onIssue,
  onRevoke,
  busy,
}: {
  readonly keys: ReadonlyArray<StaffKeyRow>
  readonly onIssue: (input: { readonly code: string; readonly kind: "percent" | "unlimited"; readonly percent?: number; readonly capCents?: number; readonly limit: number; readonly label: string }) => void
  readonly onRevoke: (code: string) => void
  readonly busy: boolean
}) {
  const [open, setOpen] = useState(false)
  const [word, setWord] = useState("PARTNER")
  const [kind, setKind] = useState<"percent" | "unlimited">("percent")
  const [percent, setPercent] = useState("50")
  const [cap, setCap] = useState("50")
  const [limit, setLimit] = useState("25")
  const [label, setLabel] = useState("")

  const issue = () => {
    const cleanWord = word.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") || "DEAL"
    const code = `VC-${cleanWord}-2026`
    onIssue({
      code,
      kind,
      percent: kind === "percent" ? Number(percent) : undefined,
      capCents: kind === "unlimited" ? Math.round(Number(cap) * 100) : undefined,
      limit: Math.max(1, Number(limit) || 1),
      label: label.trim() || `${cleanWord} deal`,
    })
    setOpen(false)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{keys.filter((k) => k.state === "active").length} active deal keys</span>
        <Button size="sm" onClick={() => setOpen(true)}>New deal key</Button>
      </div>
      <Card className="p-0">
        {keys.length === 0 ? (
          <EmptyState title="No deal keys issued yet" />
        ) : (
          <Table aria-label="Deal keys">
            <TableHeader>
              <TableRow>
                <TableHead>Key</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead className="text-right">Uses</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.map((k) => (
                <TableRow key={k.code}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <code className={k.state === "revoked" ? "font-mono text-xs text-muted-foreground line-through" : "font-mono text-xs"}>{k.code}</code>
                      {k.state === "active" ? <CopyButton value={k.code} label={`Copy ${k.code}`} /> : null}
                    </div>
                  </TableCell>
                  <TableCell>{k.kind === "unlimited" ? `Free usage to ${dollars(k.capCents ?? 0)}/mo` : `${k.percent ?? 0}% off`}</TableCell>
                  <TableCell className="text-right tabular-nums">{k.uses} of {k.limit}</TableCell>
                  <TableCell>{k.expires}</TableCell>
                  <TableCell className="text-right">
                    {k.state === "active" ? (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => onRevoke(k.code)}>Revoke</Button>
                    ) : (
                      <Badge variant="neutral">Revoked</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Issue deal key</DialogTitle>
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); issue() }}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="staff-key-word">Code word (VC-&lt;WORD&gt;-&lt;4&gt;)</Label>
              <Input id="staff-key-word" value={word} onChange={(e) => setWord(e.target.value)} className="font-mono" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="staff-key-kind">Discount kind</Label>
              <Select id="staff-key-kind" value={kind} onValueChange={(v) => setKind(v === "unlimited" ? "unlimited" : "percent")}>
                <SelectOption value="percent">Percent off</SelectOption>
                <SelectOption value="unlimited">Free usage up to cap</SelectOption>
              </Select>
            </div>
            {kind === "percent" ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="staff-key-pct">Percent (1–100)</Label>
                <Input id="staff-key-pct" type="number" min="1" max="100" value={percent} onChange={(e) => setPercent(e.target.value)} />
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="staff-key-cap">Monthly allowance (USD)</Label>
                <Input id="staff-key-cap" type="number" min="1" value={cap} onChange={(e) => setCap(e.target.value)} />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="staff-key-limit">Max uses</Label>
                <Input id="staff-key-limit" type="number" min="1" value={limit} onChange={(e) => setLimit(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="staff-key-label">Label</Label>
                <Input id="staff-key-label" placeholder="Launch partner" value={label} onChange={(e) => setLabel(e.target.value)} />
              </div>
            </div>
            <CardFooter>
              <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
              <Button type="submit" disabled={busy}>Issue key</Button>
            </CardFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function CleanupTab({ orphans, sweptToday, onDelete, onScan, busy }: {
  readonly orphans: ReadonlyArray<OrphanRow>
  readonly sweptToday: ReadonlyArray<{ readonly label: string; readonly count: number }>
  readonly onDelete: (id: string) => void
  readonly onScan: () => void
  readonly busy: boolean
}) {
  const spent = orphans.reduce((sum, o) => sum + o.cents, 0)
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm">{orphans.length > 0 ? `${orphans.length} unowned at providers · ${usd(spent)} spent so far` : "Nothing unowned at providers"}</span>
        <Button size="sm" variant="outline" disabled={busy} onClick={onScan}>Scan providers</Button>
      </div>
      {orphans.length > 0 ? (
        <Card className="gap-0 p-0">
          {orphans.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm first:border-t-0">
              <div className="flex flex-col">
                <span className="font-medium">{o.what} at {o.via}</span>
                <span className="font-mono text-xs text-muted-foreground">{o.id} · {agoText(o.hours * 60)} · {usd(o.cents)}</span>
              </div>
              <Button size="sm" variant="destructive" disabled={busy} onClick={() => onDelete(o.id)}>Delete</Button>
            </div>
          ))}
        </Card>
      ) : null}
      {sweptToday.length > 0 ? (
        <Card className="gap-0 p-0">
          <div className="px-4 py-2 text-xs font-medium text-muted-foreground">Cleaned up today</div>
          {sweptToday.map((s) => (
            <div key={s.label} className="flex items-center justify-between border-t border-border px-4 py-2.5 text-sm">
              <span>{s.label}</span>
              <span className="tabular-nums">{s.count}</span>
            </div>
          ))}
        </Card>
      ) : null}
    </div>
  )
}

export function StaffScreen({ self }: { readonly self: Self }) {
  const { toast } = useToast()
  const staffOrg = self.viewer.orgs[0]?.id
  const live = useFrame(self.runtime, self.viewer.staff && staffOrg ? staffOf(staffOrg) : undefined, "missing")
  const frame = valueOf(live) ?? fallback
  const [suspended, setSuspended] = useState<Readonly<Record<string, boolean>>>({})
  const [suspendTarget, setSuspendTarget] = useState<TenantRow | undefined>(undefined)
  const [reason, setReason] = useState("")
  const [supportOrg, setSupportOrg] = useState<TenantRow | undefined>(undefined)
  const [localKeys, setLocalKeys] = useState<ReadonlyArray<StaffKeyRow> | undefined>(undefined)
  const [deletedOrphans, setDeletedOrphans] = useState<ReadonlyArray<string>>([])
  const [busy, setBusy] = useState(false)

  if (!self.viewer.staff) {
    return <EmptyState title="Not found" />
  }

  const raw = self.route.params.section
  const section = sections.some(([id]) => id === raw) ? raw ?? "organizations" : "organizations"
  const keys = localKeys ?? frame.keys
  const orphans = frame.orphans.filter((o) => !deletedOrphans.includes(o.id))

  const run: StaffRun = async (tool, input, message, after) => {
    setBusy(true)
    const outcome = await attempt(self.runtime, callTool(tool, input))
    setBusy(false)
    if (outcome.kind === "failed" || outcome.value.kind === "refused") {
      toast({ title: "Staff action failed", variant: "danger" })
      return
    }
    after?.()
    toast({ title: message, variant: "success" })
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <Tabs value={section} onValueChange={(next) => navigate(`${to.staff()}/${next}`)}>
        <TabsList aria-label="Staff console sections">
          {sections.map(([id, label]) => <TabsTrigger key={id} value={id}>{label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="organizations" className="pt-4">
          <OrganizationsTab
            frame={frame}
            suspended={suspended}
            supportOrg={supportOrg}
            onOpenSupport={(org) => void run("identity_openSupportView", { org: org.id }, `Opened ${org.name} read-only`, () => setSupportOrg(org))}
            onCloseSupport={() => setSupportOrg(undefined)}
            onAskSuspend={(org) => { setReason(""); setSuspendTarget(org) }}
            onReinstate={(org) => void run("identity_reinstate", { org: org.id }, `Reinstated ${org.name}`, () => setSuspended((p) => ({ ...p, [org.id]: false })))}
            busy={busy}
          />
        </TabsContent>
        <TabsContent value="keys" className="pt-4">
          <KeysTab
            keys={keys}
            busy={busy}
            onIssue={(input) => void run(input.kind === "percent" ? "keys_issuePercent" : "keys_issueUnlimited", input, `Issued ${input.code}`, () => {
              setLocalKeys([{ ...input, uses: 0, expires: "2027-06-02", state: "active" }, ...keys])
            })}
            onRevoke={(code) => void run("keys_revoke", { code }, `Revoked ${code}`, () => {
              setLocalKeys(keys.map((k) => (k.code === code ? { ...k, state: "revoked" } : k)))
            })}
          />
        </TabsContent>
        <TabsContent value="cleanup" className="pt-4">
          <CleanupTab
            orphans={orphans}
            sweptToday={frame.sweptToday}
            busy={busy}
            onScan={() => void run("containers_readContainer", {}, "Provider scan complete")}
            onDelete={(id) => void run("containers_destroy", { resource: id }, `Deleted ${id}`, () => setDeletedOrphans((p) => [...p, id]))}
          />
        </TabsContent>
      </Tabs>

      <Dialog open={suspendTarget !== undefined} onOpenChange={(open) => { if (!open) setSuspendTarget(undefined) }}>
        <DialogContent>
          <DialogTitle>Suspend {suspendTarget?.name ?? ""}</DialogTitle>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!suspendTarget || !reason.trim()) return
              const target = suspendTarget
              void run("identity_suspend", { org: target.id, reason: reason.trim() }, `Suspended ${target.name}`, () => {
                setSuspended((p) => ({ ...p, [target.id]: true }))
                setSuspendTarget(undefined)
              })
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="staff-suspend-reason">Reason</Label>
              <Input id="staff-suspend-reason" placeholder="Abuse or unpaid balance" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <CardFooter>
              <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
              <Button type="submit" variant="destructive" disabled={busy || !reason.trim()}>Suspend</Button>
            </CardFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
