// spec/identity/index.md, "Story: Work as a team"; spec/identity/index.md, "Story: Remove someone completely"; spec/identity/index.md, "Story: Close the organization"
import {
  Alert,
  Badge,
  Button,
  Card,
  CardFooter,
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
import { agoText } from "../../money.ts"
import { attempt } from "../../run.ts"
import { may, type Role } from "../../shell/may.ts"
import { useFrame, valueOf } from "../../shell/watches.ts"
import { to, type Where } from "../../shell/where.ts"
import { callTool } from "../../transport.vibe"

const MemberSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  email: Schema.String,
  role: Schema.Literals(["Owner", "Admin", "Developer", "Billing"]),
  pending: Schema.optional(Schema.Boolean),
  expiresDays: Schema.optional(Schema.Number),
})

const AuditEntrySchema = Schema.Struct({
  id: Schema.String,
  what: Schema.String,
  by: Schema.String,
  channel: Schema.String,
  kind: Schema.String,
  minutesAgo: Schema.Number,
})

const TeamFrameSchema = Schema.Struct({
  closed: Schema.optional(Schema.Boolean),
  restoreDaysLeft: Schema.optional(Schema.Number),
  members: Schema.Array(MemberSchema),
  activity: Schema.Array(AuditEntrySchema),
})

type MemberRow = Schema.Schema.Type<typeof MemberSchema>
type AuditEntry = Schema.Schema.Type<typeof AuditEntrySchema>
type TeamFrame = Schema.Schema.Type<typeof TeamFrameSchema>

const teamOf = (org: OrgId): Watch<TeamFrame> => ({
  schema: TeamFrameSchema,
  cell: { kind: "org", org },
  area: "identity",
  key: "team" as InstanceKey,
})

const allRoles: ReadonlyArray<Role> = ["Owner", "Admin", "Developer", "Billing"]
const activityKinds = [
  ["all", "All activity"],
  ["members", "Members"],
  ["organization", "Organization"],
  ["approvals", "Approvals"],
  ["shipping", "Shipping"],
  ["money", "Money"],
  ["staff", "Staff"],
] as const

function MembersTable({
  members,
  ownersCount,
  canManage,
  isOwner,
  assignableRoles,
  onChangeRole,
  onRequestRemove,
}: {
  readonly members: ReadonlyArray<MemberRow>
  readonly ownersCount: number
  readonly canManage: boolean
  readonly isOwner: boolean
  readonly assignableRoles: ReadonlyArray<Role>
  readonly onChangeRole: (member: MemberRow, role: Role) => void
  readonly onRequestRemove: (member: MemberRow) => void
}) {
  return (
    <Card className="p-0">
      <Table aria-label="Organization members">
        <TableHeader>
          <TableRow>
            <TableHead>Member</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Role</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((member) => {
            const canEdit = canManage && (isOwner || member.role !== "Owner")
            const isLastOwner = member.role === "Owner" && !member.pending && ownersCount <= 1
            return (
              <TableRow key={member.id}>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-medium">{member.name}</span>
                    <span className="text-xs text-muted-foreground">{member.email}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={member.pending ? "warning" : "success"} dot>
                    {member.pending ? `Invited · ${member.expiresDays ?? 7}d` : "Active"}
                  </Badge>
                </TableCell>
                <TableCell>
                  {canEdit && !member.pending ? (
                    <Select
                      aria-label={`Role for ${member.name}`}
                      value={member.role}
                      disabled={isLastOwner}
                      onValueChange={(next) => onChangeRole(member, next as Role)}
                      className="w-36"
                    >
                      {assignableRoles.map((r) => <SelectOption key={r} value={r}>{r}</SelectOption>)}
                    </Select>
                  ) : (
                    <span className="text-sm text-muted-foreground">{member.role}</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {canEdit && !isLastOwner ? (
                    <Button variant="ghost" size="sm" onClick={() => onRequestRemove(member)}>
                      {member.pending ? "Cancel invite" : "Remove"}
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Card>
  )
}

function ActivityPanel({
  entries,
  kind,
  onKindChange,
  onExport,
}: {
  readonly entries: ReadonlyArray<AuditEntry>
  readonly kind: string
  readonly onKindChange: (value: string) => void
  readonly onExport: () => void
}) {
  const filtered = entries.filter((entry) => kind === "all" || entry.kind === kind)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Label htmlFor="activity-filter">Filter</Label>
          <Select id="activity-filter" value={kind} onValueChange={onKindChange} className="w-44">
            {activityKinds.map(([value, label]) => <SelectOption key={value} value={value}>{label}</SelectOption>)}
          </Select>
        </div>
        <Button variant="outline" size="sm" onClick={onExport}>Export activity</Button>
      </div>
      <Card className="p-0">
        {filtered.length === 0 ? (
          <EmptyState title="No activity recorded yet" />
        ) : (
          <Table aria-label="12-month activity log">
            <TableHeader>
              <TableRow>
                <TableHead>Event</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead className="text-right">When</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>{entry.what}</TableCell>
                  <TableCell className="text-muted-foreground">{entry.by}</TableCell>
                  <TableCell><Badge variant="neutral">{entry.channel}</Badge></TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">{agoText(entry.minutesAgo)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  )
}

export function TeamScreen({ where }: { readonly where: Where }) {
  const { toast } = useToast()
  const role = where.orgFrame?.role
  const canView = may(role, "team")
  const canManage = may(role, "manage")
  const canAudit = may(role, "audit")
  const isOwner = may(role, "owner")
  const live = valueOf(useFrame(where.runtime, canView ? teamOf(where.org) : undefined, "missing"))

  const defaultMembers: ReadonlyArray<MemberRow> = [
    { id: where.viewer.id, name: where.viewer.name, email: where.viewer.email, role: role ?? "Developer" },
  ]
  const [localMembers, setLocalMembers] = useState<ReadonlyArray<MemberRow> | undefined>(undefined)
  const [orgNameOverride, setOrgNameOverride] = useState<string | undefined>(undefined)
  const [closedOverride, setClosedOverride] = useState<boolean | undefined>(undefined)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteRole, setInviteRole] = useState<Role>("Developer")
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameDraft, setRenameDraft] = useState(where.orgFrame?.name ?? "")
  const [removeTarget, setRemoveTarget] = useState<MemberRow | undefined>(undefined)
  const [closeOpen, setCloseOpen] = useState(false)
  const [auditKind, setAuditKind] = useState("all")
  const [busy, setBusy] = useState(false)

  if (!canView) {
    return <EmptyState title="Team management is available to Owners, Admins, and Developers." />
  }

  const members = localMembers ?? live?.members ?? defaultMembers
  const activity = live?.activity ?? []
  const orgName = orgNameOverride ?? where.orgFrame?.name ?? where.org
  const isClosed = closedOverride ?? live?.closed ?? false
  const activeTab = canAudit && where.route.params.section === "activity" ? "activity" : "members"
  const ownersCount = members.filter((m) => m.role === "Owner" && !m.pending).length
  const assignableRoles = isOwner ? allRoles : allRoles.filter((r) => r !== "Owner")

  const runTeam = async (tool: string, input: Record<string, unknown>, message: string, after?: () => void) => {
    setBusy(true)
    const outcome = await attempt(where.runtime, callTool(tool, { org: where.org, ...input }))
    setBusy(false)
    if (outcome.kind === "failed" || outcome.value.kind === "refused") {
      toast({ title: "Team action could not be completed", variant: "danger" })
      return
    }
    after?.()
    toast({ title: message, variant: "success" })
  }

  const sendInvite = () => {
    const email = inviteEmail.trim()
    if (!email) return
    void runTeam("identity_inviteMember", { email, role: inviteRole }, `Invited ${email} as ${inviteRole}`, () => {
      setLocalMembers([...members, { id: `invite-${email}`, name: email, email, role: inviteRole, pending: true, expiresDays: 7 }])
      setInviteEmail("")
      setInviteOpen(false)
    })
  }

  const changeRole = (member: MemberRow, nextRole: Role) => {
    if (member.role === nextRole) return
    if (member.role === "Owner" && ownersCount <= 1) {
      toast({ title: `${orgName} needs another owner first`, variant: "warning" })
      return
    }
    void runTeam("identity_changeRole", { member: member.id, role: nextRole }, `${member.name} is now ${nextRole}`, () => {
      setLocalMembers(members.map((m) => (m.id === member.id ? { ...m, role: nextRole } : m)))
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      {isClosed ? (
        <Alert variant="warn">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>This organization is closed. Data is retained for {live?.restoreDaysLeft ?? 30} days.</span>
            {isOwner ? (
              <Button size="sm" disabled={busy} onClick={() => void runTeam("identity_restoreOrganization", {}, `${orgName} restored`, () => setClosedOverride(false))}>
                Restore
              </Button>
            ) : null}
          </div>
        </Alert>
      ) : null}

      <Tabs
        value={activeTab}
        variant="segmented"
        onValueChange={(next) => navigate(`${to.orgPlace(where.org, "team")}${next === "activity" ? "/activity" : ""}`)}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList aria-label="Team sections">
            <TabsTrigger value="members">Members</TabsTrigger>
            {canAudit ? <TabsTrigger value="activity">Activity</TabsTrigger> : null}
          </TabsList>
          <div className="flex items-center gap-2">
            {isOwner ? (
              <Button variant="ghost" size="sm" onClick={() => { setRenameDraft(orgName); setRenameOpen(true) }}>
                Rename organization
              </Button>
            ) : null}
            {canManage ? <Button size="sm" onClick={() => setInviteOpen(true)}>Invite member</Button> : null}
          </div>
        </div>

        <TabsContent value="members" className="flex flex-col gap-6">
          <MembersTable
            members={members}
            ownersCount={ownersCount}
            canManage={canManage}
            isOwner={isOwner}
            assignableRoles={assignableRoles}
            onChangeRole={changeRole}
            onRequestRemove={setRemoveTarget}
          />
          {isOwner && !isClosed ? (
            <div>
              <Button variant="destructive" onClick={() => setCloseOpen(true)}>Close organization</Button>
            </div>
          ) : null}
        </TabsContent>

        {canAudit ? (
          <TabsContent value="activity">
            <ActivityPanel
              entries={activity}
              kind={auditKind}
              onKindChange={setAuditKind}
              onExport={() => void runTeam("identity_exportActivity", { kind: auditKind }, "Activity export ready")}
            />
          </TabsContent>
        ) : null}
      </Tabs>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogTitle>Invite member</DialogTitle>
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); sendInvite() }}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invite-email">Email</Label>
              <Input id="invite-email" type="email" placeholder="teammate@example.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invite-role">Role</Label>
              <Select id="invite-role" value={inviteRole} onValueChange={(v) => setInviteRole(v as Role)}>
                {assignableRoles.map((r) => <SelectOption key={r} value={r}>{r}</SelectOption>)}
              </Select>
            </div>
            <CardFooter>
              <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
              <Button type="submit" disabled={busy} loading={busy}>Send invite</Button>
            </CardFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogTitle>Rename organization</DialogTitle>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              const trimmed = renameDraft.trim()
              if (trimmed) {
                void runTeam("identity_renameOrganization", { name: trimmed }, `Renamed organization to ${trimmed}`, () => {
                  setOrgNameOverride(trimmed)
                  setRenameOpen(false)
                })
              }
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="org-name-input">Organization name</Label>
              <Input id="org-name-input" value={renameDraft} onChange={(e) => setRenameDraft(e.target.value)} />
            </div>
            <CardFooter>
              <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
              <Button type="submit" disabled={busy} loading={busy}>Save name</Button>
            </CardFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={removeTarget !== undefined} onOpenChange={(open) => { if (!open) setRemoveTarget(undefined) }}>
        <DialogContent>
          <DialogTitle>{removeTarget?.pending ? `Cancel invite for ${removeTarget.email}` : `Remove ${removeTarget?.name ?? ""}`}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {removeTarget?.pending ? "The invitation link will stop working immediately." : "They lose access immediately and their active sessions and cloud boxes end."}
          </p>
          <CardFooter>
            <DialogClose asChild><Button variant="ghost">Keep</Button></DialogClose>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                if (!removeTarget) return
                const target = removeTarget
                const tool = target.pending ? "identity_cancelInvite" : "identity_removeMember"
                const msg = target.pending ? `Cancelled invite for ${target.email}` : `Removed ${target.name}`
                void runTeam(tool, { member: target.id, email: target.email }, msg, () => {
                  setLocalMembers(members.filter((m) => m.id !== target.id))
                  setRemoveTarget(undefined)
                })
              }}
            >
              {removeTarget?.pending ? "Cancel invite" : "Remove"}
            </Button>
          </CardFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
        <DialogContent>
          <DialogTitle>Close {orgName}</DialogTitle>
          <p className="text-sm text-muted-foreground">Builds and production stop immediately. Data, domains, and secrets are kept for 30 days so you can restore.</p>
          <CardFooter>
            <DialogClose asChild><Button variant="ghost">Keep open</Button></DialogClose>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => void runTeam("identity_closeOrganization", {}, "Organization closed. Restore within 30 days.", () => {
                setClosedOverride(true)
                setCloseOpen(false)
                navigate("/account/closed")
              })}
            >
              Close organization
            </Button>
          </CardFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
