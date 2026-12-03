# Identity and teams

One organization's membership: how many people hold each role, and one person
under watch with their role, what is running for them and what their account
holds. Why:
[PRD, Identity and teams](../product/prd.md#identity-and-teams).

## Story: Work as a team

> As an owner, I want to bring people in with a role that says exactly what
> they may do, so that a team can share a project without sharing every
> power.

### An organization counts the people in each role and watches one person

A member is someone with a seat: an Owner, Admin, Developer or Billing
member. The watched person is an outsider until invited and removed after
leaving; the counts include them while they are a member, and no count is
negative. A reviewer comments without an account, so none is counted and
the watched person is never one. Nobody goes back to being an outsider.
Whoever acts is known by their role; VibeCloud's staff act as Staff and hold
no seat. The organization is also active, deleted or purged, may be
suspended, and counts the entries in its record. The watched person's
account holds their passkeys and agent logins, and may be deleted.

```quint
type Role = Owner | Admin | Developer | Billing | Reviewer | Outsider | Removed | Staff
type Permission = DeleteOrganization | ManageMembers | ManageSecrets | ManageDomains | ApproveProduction
  | Build | Preview | RequestProduction | SeeUsage | ManageCards | SeeInvoices | SetCaps | Comment | ReadRecord
type Resource = Session | Container | CloudBox
type Phase = Active | Deleted | Purged
type Org = {
  owners: int, admins: int, developers: int, billers: int,
  watched: Role, sessions: int, containers: int, boxes: int,
  phase: Phase, daysDeleted: int, finalInvoice: bool, suspended: bool, recorded: int,
  passkeys: int, agentLogins: int, accountDeleted: bool
}

pure val initial: Org = {
  owners: 1, admins: 0, developers: 0, billers: 0,
  watched: Outsider, sessions: 0, containers: 0, boxes: 0,
  phase: Active, daysDeleted: 0, finalInvoice: false, suspended: false, recorded: 0,
  passkeys: 1, agentLogins: 1, accountDeleted: false
}

pure def seated(role: Role): bool =
  role == Owner or role == Admin or role == Developer or role == Billing

pure def headcount(role: Role, o: Org): int =
  if (role == Owner) o.owners else if (role == Admin) o.admins
  else if (role == Developer) o.developers else if (role == Billing) o.billers else 0

pure def alwaysWatchedMemberIsCounted(o: Org): bool =
  o.admins >= 0 and o.developers >= 0 and o.billers >= 0 and
  (seated(o.watched) implies headcount(o.watched, o) >= 1)

pure def alwaysWatchedIsNeverAReviewer(o: Org): bool = o.watched != Reviewer

pure def stepNobodyBecomesAnOutsider(before: Org, after: Org): bool =
  after.watched == Outsider implies before.watched == Outsider
```

### Each role may do what its row of the permission table says, and nothing else

An Owner may do everything, and only an Owner deletes the organization. A
Reviewer only comments. Someone who is not in the table, a removed member or
staff included, holds none of these permissions; staff act only as
"Suspend an organization" and "Answer a support question" say. An Admin may do everything a Developer may,
runs the team (members, secrets, domains and production approvals) and pays
(usage, cards, invoices and caps).
No member but an Owner comments as a reviewer does.

```quint
pure def may(role: Role, permission: Permission): bool =
  if (role == Owner) true
  else if (role == Admin)
    permission == Build or permission == Preview or permission == RequestProduction or
    permission == ManageMembers or permission == ManageSecrets or
    permission == ManageDomains or permission == ApproveProduction or permission == ReadRecord or
    permission == SeeUsage or permission == ManageCards or permission == SeeInvoices or permission == SetCaps
  else if (role == Developer)
    permission == Build or permission == Preview or permission == RequestProduction
  else if (role == Billing)
    permission == SeeUsage or permission == ManageCards or permission == SeeInvoices or permission == SetCaps
  else if (role == Reviewer) permission == Comment
  else false

pure def lawOwnerMayDoEverything(permission: Permission): bool = may(Owner, permission)

pure def lawAdminMayDoWhatADeveloperMay(permission: Permission): bool =
  may(Developer, permission) implies may(Admin, permission)

pure def lawOnlyAnOwnerDeletesTheOrganization(role: Role): bool =
  may(role, DeleteOrganization) iff (role == Owner)

pure def lawReviewerOnlyComments(permission: Permission): bool =
  (may(Reviewer, permission) iff (permission == Comment)) and
  not(may(Outsider, permission)) and not(may(Removed, permission)) and not(may(Staff, permission))
```

### Running the team, building and paying are separate powers

Members, secrets, domains and production approvals need an Owner or an
Admin. A Developer asks for production and cannot approve it. Nothing a
Developer may do can a Billing member do.

```quint
pure def runsTheTeam(role: Role): bool = role == Owner or role == Admin

pure def lawTeamPowersNeedAnOwnerOrAdmin(role: Role): bool =
  (may(role, ManageMembers) iff runsTheTeam(role)) and (may(role, ManageSecrets) iff runsTheTeam(role)) and
  (may(role, ManageDomains) iff runsTheTeam(role)) and (may(role, ApproveProduction) iff runsTheTeam(role))

pure def lawBuildingAndPayingShareNothing(permission: Permission): bool =
  not(may(Developer, permission) and may(Billing, permission)) and
  may(Developer, RequestProduction) and not(may(Developer, ApproveProduction))
```

### Only an Owner or an Admin changes who is a member, and only an Owner makes or removes an Owner

```quint
pure def appoints(actor: Role, role: Role): bool =
  may(actor, ManageMembers) and (role != Owner or actor == Owner)

pure def lawOnlyOwnersAppointOwners(actor: Role, role: Role): bool =
  (appoints(actor, role) implies runsTheTeam(actor)) and (appoints(actor, Owner) iff (actor == Owner))
```

### A person joins in a seat given by a member who may give it

Whoever acts must hold their own role in this organization. Another person
is admitted, or the watched person is invited, also back after removal.
Nobody joins a deleted organization, and a deleted account is never invited.

```quint
pure def entitled(by: Role, role: Role, o: Org): bool = appoints(by, role) and headcount(by, o) > 0

pure def adjust(role: Role, change: int, o: Org): Org =
  if (role == Owner) { ...o, owners: o.owners + change }
  else if (role == Admin) { ...o, admins: o.admins + change }
  else if (role == Developer) { ...o, developers: o.developers + change }
  else if (role == Billing) { ...o, billers: o.billers + change }
  else o

pure def canAdmit(o: Org, role: Role, by: Role): bool =
  o.phase == Active and seated(role) and entitled(by, role, o)
pure def admit(o: Org, role: Role, by: Role): Org =
  val joined = adjust(role, 1, o)
  { ...joined, recorded: o.recorded + 1 }

pure def canInvite(o: Org, role: Role, by: Role): bool =
  o.phase == Active and not(o.accountDeleted) and not(seated(o.watched)) and seated(role) and entitled(by, role, o)
pure def invite(o: Org, role: Role, by: Role): Org =
  val joined = adjust(role, 1, o)
  { ...joined, watched: role, recorded: o.recorded + 1 }
```

### A member's role can be changed by someone who may give the new role and take the old one

Not in a deleted organization. A member moved to a role that does not build
loses what was running for them.

```quint
pure def soleOwner(o: Org): bool = o.watched == Owner and o.owners == 1

pure def canChangeRole(o: Org, role: Role, by: Role): bool =
  o.phase == Active and seated(o.watched) and seated(role) and role != o.watched and not(soleOwner(o)) and
  entitled(by, role, o) and entitled(by, o.watched, o)
pure def changeRole(o: Org, role: Role, by: Role): Org =
  val vacated = adjust(o.watched, -1, o)
  val filled = adjust(role, 1, vacated)
  if (builds(role)) { ...filled, watched: role, recorded: o.recorded + 1 }
  else { ...filled, watched: role, recorded: o.recorded + 1, sessions: 0, containers: 0, boxes: 0 }
```

### An organization always has an owner: the last one cannot leave or be demoted

```quint
pure def alwaysHasAnOwner(o: Org): bool = o.owners >= 1

pure def stepLastOwnerStays(before: Org, after: Org): bool =
  soleOwner(before) implies after.watched == Owner
```

### Every change of who is a member and every staff action is recorded once, and only an Owner or an Admin reads the record

On screen the record is Team › Activity. Each entry says who, when and from
which channel, and is kept 12 months. Its kinds, each written by the spec
that does it:

- Members: invite, admit, role change, remove, leave and the account
  deletion of a member, written here.
- Staff: suspending, reinstating and opening the support view, written here.
- Approvals: every approval given or declined, written by
  [Approvals](../approvals/index.md#every-approval-given-or-declined-is-recorded-once-and-a-persons-own-action-in-the-same-entry).
- Deploys and secrets: every production deploy, rollback and secret change,
  written by
  [Hosting](../hosting/index.md#every-production-deploy-rollback-and-secret-change-is-recorded-once).
- Keys: every deal key applied, written by
  [Keys](../keys/index.md#applying-a-key-is-recorded-once).

Here, each of those membership changes and staff actions adds one entry,
and nothing else adds one. Nothing ever takes an entry away.

```quint
pure def recordedEvent(via: str): bool =
  via == "admit" or via == "invite" or via == "changeRole" or via == "remove" or
  via == "leave" or via == "dismiss" or via == "suspend" or via == "reinstate" or
  via == "openSupportView"

pure def addsToTheRecord(before: Org, via: str): bool =
  recordedEvent(via) or (via == "deleteAccount" and seated(before.watched))

pure def stepEveryMembershipChangeIsRecorded(before: Org, via: str, after: Org): bool =
  if (addsToTheRecord(before, via)) after.recorded == before.recorded + 1 else after.recorded == before.recorded

pure def lawOnlyOwnersAndAdminsReadTheRecord(role: Role): bool = may(role, ReadRecord) iff runsTheTeam(role)
```

### A team can have someone in every role

```quint
pure def sometimesEveryRoleFilled(o: Org): bool = o.admins > 0 and o.developers > 0 and o.billers > 0

pure val eval_witness_sometimesEveryRoleFilled =
  (("admit", Admin, Owner), ("admit", Developer, Admin), ("admit", Billing, Admin))
```

## Story: Remove someone completely

> As an owner or admin, I want removing a member to end everything running
> for them at once, so that nobody keeps access through a session or a box
> left behind.

### Only an Owner, an Admin or a Developer has sessions, containers and cloud boxes

These are the builders the plan charges for; a Billing member runs nothing.
Nothing starts in an organization that is deleted or suspended.

```quint
pure def builds(role: Role): bool = role == Owner or role == Admin or role == Developer

pure def running(resource: Resource, o: Org): int =
  if (resource == Session) o.sessions else if (resource == Container) o.containers else o.boxes

pure def canStart(o: Org, resource: Resource): bool =
  builds(o.watched) and o.phase == Active and not(o.suspended)
pure def start(o: Org, resource: Resource): Org =
  if (resource == Session) { ...o, sessions: o.sessions + 1 }
  else if (resource == Container) { ...o, containers: o.containers + 1 }
  else { ...o, boxes: o.boxes + 1 }

pure def canStop(o: Org, resource: Resource): bool = running(resource, o) > 0
pure def stop(o: Org, resource: Resource): Org =
  if (resource == Session) { ...o, sessions: o.sessions - 1 }
  else if (resource == Container) { ...o, containers: o.containers - 1 }
  else { ...o, boxes: o.boxes - 1 }

pure def alwaysOnlyBuildersRunAnything(o: Org): bool =
  o.sessions >= 0 and o.containers >= 0 and o.boxes >= 0 and
  (not(builds(o.watched)) implies (o.sessions == 0 and o.containers == 0 and o.boxes == 0))
```

### Only an Owner or an Admin removes a member, only an Owner removes an Owner, and anyone but the last owner may leave

Another member is dismissed, or the watched one is removed or leaves. Not in
a deleted organization.

```quint
pure def cleared(role: Role, o: Org): Org =
  val vacated = adjust(role, -1, o)
  { ...vacated, watched: Removed, sessions: 0, containers: 0, boxes: 0, recorded: o.recorded + 1 }

pure def canRemove(o: Org, by: Role): bool =
  o.phase == Active and seated(o.watched) and not(soleOwner(o)) and entitled(by, o.watched, o)
pure def remove(o: Org, by: Role): Org = cleared(o.watched, o)

pure def canLeave(o: Org): bool = o.phase == Active and seated(o.watched) and not(soleOwner(o))
pure def leave(o: Org): Org = cleared(o.watched, o)

pure def others(role: Role, o: Org): int = headcount(role, o) - (if (o.watched == role) 1 else 0)

pure def canDismiss(o: Org, role: Role, by: Role): bool =
  o.phase == Active and others(role, o) > 0 and (role != Owner or o.owners > 1) and entitled(by, role, o)
pure def dismiss(o: Org, role: Role, by: Role): Org =
  val vacated = adjust(role, -1, o)
  { ...vacated, recorded: o.recorded + 1 }
```

### Removing a member ends their sessions, containers and cloud boxes at once

```quint
pure def stepRemovalEndsEverything(before: Org, after: Org): bool =
  (seated(before.watched) and not(seated(after.watched))) implies
    (after.watched == Removed and after.sessions == 0 and after.containers == 0 and after.boxes == 0)
```

### A member can be removed

```quint
pure def sometimesRemoved(o: Org): bool = o.watched == Removed
```

## Story: Close the organization

> As an owner, I want deleting the organization to stop everything at once
> and keep the data 30 days, so that I can change my mind and get one last
> bill.

### Only an Owner deletes or restores the organization

An Owner restores it only while its data is still kept.

```quint
pure def canCloseOrganization(o: Org, by: Role): bool =
  may(by, DeleteOrganization) and headcount(by, o) > 0 and o.phase == Active
pure def closeOrganization(o: Org, by: Role): Org =
  { ...o, phase: Deleted, daysDeleted: 0, sessions: 0, containers: 0, boxes: 0 }

pure def canRestore(o: Org, by: Role): bool =
  may(by, DeleteOrganization) and headcount(by, o) > 0 and o.phase == Deleted and o.daysDeleted < retentionDays
pure def restore(o: Org, by: Role): Org = { ...o, phase: Active }
```

### Deleting the organization stops everything it runs

A deleted or purged organization runs no session, container or cloud box.

```quint
pure def alwaysAClosedOrganizationRunsNothing(o: Org): bool =
  o.phase != Active implies (o.sessions == 0 and o.containers == 0 and o.boxes == 0)
```

### A deleted organization is purged after 30 days, with a final invoice

Its data is kept 30 days and can be restored in that time. Only then is it
purged, and a final invoice is sent when it is. A purged organization stays
purged.

```quint
pure val retentionDays = 30
pure val daysValues = Set(1, 10, 30)

pure def canElapse(o: Org, days: int): bool = o.phase == Deleted and days > 0
pure def elapse(o: Org, days: int): Org = { ...o, daysDeleted: o.daysDeleted + days }

pure def canPurge(o: Org): bool = o.phase == Deleted and o.daysDeleted >= retentionDays
pure def purge(o: Org): Org = { ...o, phase: Purged, finalInvoice: true }

pure def alwaysAFinalInvoiceIsSentOnPurge(o: Org): bool =
  o.daysDeleted >= 0 and (o.finalInvoice iff o.phase == Purged)

pure def stepDataIsKeptThirtyDays(before: Org, after: Org): bool =
  (before.phase == Purged implies after.phase == Purged) and
  ((before.phase == Deleted and after.phase == Active) implies before.daysDeleted < retentionDays) and
  ((before.phase != Purged and after.phase == Purged) implies
    (before.phase == Deleted and before.daysDeleted >= retentionDays))
```

### An organization can be purged after 30 days

```quint
pure def sometimesPurged(o: Org): bool = o.phase == Purged

pure val eval_witness_sometimesPurged =
  (("closeOrganization", Owner), ("elapse", 30, Owner), ("purge", Owner))
```

## Story: Delete my account

> As a person, I want to delete my account, so that nothing of mine stays.

### Deleting my account leaves every organization, ends my sessions, containers and cloud boxes, and deletes my passkeys and agent logins at once

In an organization where I hold a seat I leave it, as if I had left; where
I hold none there is nothing to leave. A deleted account stays deleted: it
holds no seat, passkey or agent login again. On screen this is Your account
› Delete my account.

```quint
pure def deleteAccount(o: Org): Org =
  val left = if (seated(o.watched)) cleared(o.watched, o) else o
  { ...left, accountDeleted: true, passkeys: 0, agentLogins: 0 }

pure def alwaysADeletedAccountHoldsNothing(o: Org): bool =
  o.passkeys >= 0 and o.agentLogins >= 0 and
  (o.accountDeleted implies (not(seated(o.watched)) and o.passkeys == 0 and o.agentLogins == 0))

pure def stepDeletingMyAccountEndsEverything(before: Org, via: str, after: Org): bool =
  (before.accountDeleted implies after.accountDeleted) and
  (via == "deleteAccount" implies
    (after.accountDeleted and not(seated(after.watched)) and after.sessions == 0 and
     after.containers == 0 and after.boxes == 0 and after.passkeys == 0 and after.agentLogins == 0))
```

### Deleting my account is refused while I am the last owner of an organization

Another owner must be appointed first. An account already deleted cannot be
deleted again.

```quint
pure def canDeleteAccount(o: Org): bool = not(o.accountDeleted) and not(soleOwner(o))

pure def stepTheLastOwnerKeepsTheirAccount(before: Org, via: str, after: Org): bool =
  via == "deleteAccount" implies not(soleOwner(before))
```

### Deleting an account is recorded in each organization it left

```quint
pure def stepAccountDeletionIsRecorded(before: Org, via: str, after: Org): bool =
  (via == "deleteAccount" and seated(before.watched)) implies after.recorded == before.recorded + 1
```

### A member can delete their account

```quint
pure def sometimesMemberDeletedTheirAccount(o: Org): bool = o.accountDeleted and o.watched == Removed

pure val eval_witness_sometimesMemberDeletedTheirAccount =
  (("invite", Developer, Owner), ("deleteAccount", Owner))
```

## Story: Suspend an organization

> As staff, I want to suspend an organization that abuses the service, so
> that nothing new starts for it until I reinstate it.

### Only staff suspend or reinstate an organization, and while it is suspended nothing new starts for any member

```quint
pure def canSuspend(o: Org, by: Role): bool = by == Staff and not(o.suspended)
pure def suspend(o: Org, by: Role): Org = { ...o, suspended: true, recorded: o.recorded + 1 }

pure def canReinstate(o: Org, by: Role): bool = by == Staff and o.suspended
pure def reinstate(o: Org, by: Role): Org = { ...o, suspended: false, recorded: o.recorded + 1 }

pure def stepNothingStartsWhileSuspended(before: Org, after: Org): bool =
  before.suspended implies
    (after.sessions <= before.sessions and after.containers <= before.containers and after.boxes <= before.boxes)
```

### An organization can be suspended

```quint
pure def sometimesSuspended(o: Org): bool = o.suspended

pure val eval_witness_sometimesSuspended = ("suspend", Staff)
```

## Story: Answer a support question

> As staff, I want to open an organization's pages read-only to answer its
> question, so that I can help without changing anything, and its owners see
> that I looked.

### Staff open an organization only in a read-only support view, and every opening is recorded

Opening it changes nothing in the organization but adding one entry to
Team › Activity, under Staff. Only staff open it, and not once the
organization is purged.

```quint
pure def canOpenSupportView(o: Org, by: Role): bool = by == Staff and o.phase != Purged
pure def openSupportView(o: Org, by: Role): Org = { ...o, recorded: o.recorded + 1 }

pure def stepTheSupportViewOnlyAddsItsEntry(before: Org, via: str, after: Org): bool =
  via == "openSupportView" implies after == { ...before, recorded: before.recorded + 1 }
```

### Staff can open the support view

```quint
pure def sometimesStaffLooked(o: Org): bool =
  o.recorded == 1 and not(o.suspended) and o.watched == Outsider and
  o.owners == 1 and o.admins == 0 and o.developers == 0 and o.billers == 0

pure val eval_witness_sometimesStaffLooked = ("openSupportView", Staff)
```
