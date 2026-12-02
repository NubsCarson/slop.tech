# Identity and teams

One organization's membership: how many people hold each role, and one person
under watch with their role and what is running for them. Why:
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
Whoever acts is known by their role.

```quint
type Role = Owner | Admin | Developer | Billing | Reviewer | Outsider | Removed
type Permission = DeleteOrganization | ManageMembers | ManageSecrets | ManageDomains | ApproveProduction
  | Build | Preview | RequestProduction | SeeUsage | ManageCards | SeeInvoices | SetCaps | Comment
type Resource = Session | Container | CloudBox
type Org = {
  owners: int, admins: int, developers: int, billers: int,
  watched: Role, sessions: int, containers: int, boxes: int
}

pure val initial: Org = {
  owners: 1, admins: 0, developers: 0, billers: 0,
  watched: Outsider, sessions: 0, containers: 0, boxes: 0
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
Reviewer only comments. Someone who is not in the table may do nothing. Read
this way an Admin approves production but does not build, preview or ask for
it, and no member but an Owner comments as a reviewer does.

```quint
pure def may(role: Role, permission: Permission): bool =
  if (role == Owner) true
  else if (role == Admin)
    permission == ManageMembers or permission == ManageSecrets or
    permission == ManageDomains or permission == ApproveProduction
  else if (role == Developer)
    permission == Build or permission == Preview or permission == RequestProduction
  else if (role == Billing)
    permission == SeeUsage or permission == ManageCards or permission == SeeInvoices or permission == SetCaps
  else if (role == Reviewer) permission == Comment
  else false

pure def lawOwnerMayDoEverything(permission: Permission): bool = may(Owner, permission)

pure def lawOnlyAnOwnerDeletesTheOrganization(role: Role): bool =
  may(role, DeleteOrganization) iff (role == Owner)

pure def lawReviewerOnlyComments(permission: Permission): bool =
  (may(Reviewer, permission) iff (permission == Comment)) and
  not(may(Outsider, permission)) and not(may(Removed, permission))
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

```quint
pure def adjust(role: Role, change: int, o: Org): Org =
  if (role == Owner) { ...o, owners: o.owners + change }
  else if (role == Admin) { ...o, admins: o.admins + change }
  else if (role == Developer) { ...o, developers: o.developers + change }
  else if (role == Billing) { ...o, billers: o.billers + change }
  else o

pure def canAdmit(o: Org, role: Role, by: Role): bool =
  seated(role) and appoints(by, role) and headcount(by, o) > 0
pure def admit(o: Org, role: Role, by: Role): Org = adjust(role, 1, o)

pure def canInvite(o: Org, role: Role, by: Role): bool =
  not(seated(o.watched)) and seated(role) and appoints(by, role) and headcount(by, o) > 0
pure def invite(o: Org, role: Role, by: Role): Org =
  val joined = adjust(role, 1, o)
  { ...joined, watched: role }
```

### A member's role can be changed by someone who may give the new role and take the old one

```quint
pure def soleOwner(o: Org): bool = o.watched == Owner and o.owners == 1

pure def canChangeRole(o: Org, role: Role, by: Role): bool =
  seated(o.watched) and seated(role) and role != o.watched and not(soleOwner(o)) and
  appoints(by, role) and appoints(by, o.watched) and headcount(by, o) > 0
pure def changeRole(o: Org, role: Role, by: Role): Org =
  val vacated = adjust(o.watched, -1, o)
  val filled = adjust(role, 1, vacated)
  { ...filled, watched: role }
```

### An organization always has an owner: the last one cannot leave or be demoted

```quint
pure def alwaysHasAnOwner(o: Org): bool = o.owners >= 1

pure def stepLastOwnerStays(before: Org, after: Org): bool =
  soleOwner(before) implies after.watched == Owner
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

### Only a member has sessions, containers and cloud boxes

Any member may have them, whatever their role: the permission table does not
decide what runs for a person.

```quint
pure def running(resource: Resource, o: Org): int =
  if (resource == Session) o.sessions else if (resource == Container) o.containers else o.boxes

pure def canStart(o: Org, resource: Resource): bool = seated(o.watched)
pure def start(o: Org, resource: Resource): Org =
  if (resource == Session) { ...o, sessions: o.sessions + 1 }
  else if (resource == Container) { ...o, containers: o.containers + 1 }
  else { ...o, boxes: o.boxes + 1 }

pure def canStop(o: Org, resource: Resource): bool = running(resource, o) > 0
pure def stop(o: Org, resource: Resource): Org =
  if (resource == Session) { ...o, sessions: o.sessions - 1 }
  else if (resource == Container) { ...o, containers: o.containers - 1 }
  else { ...o, boxes: o.boxes - 1 }

pure def alwaysOnlyMembersRunAnything(o: Org): bool =
  o.sessions >= 0 and o.containers >= 0 and o.boxes >= 0 and
  (not(seated(o.watched)) implies (o.sessions == 0 and o.containers == 0 and o.boxes == 0))
```

### Only an Owner or an Admin removes a member, only an Owner removes an Owner, and anyone but the last owner may leave

Another member is dismissed, or the watched one is removed or leaves.

```quint
pure def cleared(role: Role, o: Org): Org =
  val vacated = adjust(role, -1, o)
  { ...vacated, watched: Removed, sessions: 0, containers: 0, boxes: 0 }

pure def canRemove(o: Org, by: Role): bool =
  seated(o.watched) and not(soleOwner(o)) and appoints(by, o.watched) and headcount(by, o) > 0
pure def remove(o: Org, by: Role): Org = cleared(o.watched, o)

pure def canLeave(o: Org): bool = seated(o.watched) and not(soleOwner(o))
pure def leave(o: Org): Org = cleared(o.watched, o)

pure def others(role: Role, o: Org): int = headcount(role, o) - (if (o.watched == role) 1 else 0)

pure def canDismiss(o: Org, role: Role, by: Role): bool =
  others(role, o) > 0 and (role != Owner or o.owners > 1) and appoints(by, role) and headcount(by, o) > 0
pure def dismiss(o: Org, role: Role, by: Role): Org = adjust(role, -1, o)
```

### Removing a member ends their sessions, containers and cloud boxes at once

```quint
pure def stepRemovalEndsEverything(before: Org, after: Org): bool =
  (seated(before.watched) and not(seated(after.watched))) implies
    (after.watched == Removed and after.sessions == 0 and after.containers == 0 and after.boxes == 0)
```

### Nothing starts for someone who is not a member

```quint
pure def stepNothingStartsForANonMember(before: Org, after: Org): bool =
  not(seated(before.watched)) implies (after.sessions == 0 and after.containers == 0 and after.boxes == 0)
```

### A removed member may do nothing and appoint nobody

```quint
pure def lawRemovedMayDoNothing(permission: Permission, role: Role): bool =
  not(may(Removed, permission)) and not(appoints(Removed, role))
```

### A member can be removed, leaving nothing running behind

```quint
pure def sometimesRemoved(o: Org): bool =
  o.watched == Removed and o.sessions == 0 and o.containers == 0 and o.boxes == 0
```
