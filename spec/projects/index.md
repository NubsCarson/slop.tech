# Projects and repositories

One project's life, from the prompt that starts it to the day its data is
gone. The repository, cache, preview and containers behind it are never the
user's to set up, and what the user makes is always theirs to take away.
Times are whole days.
Why: [PRD, Projects and repositories](../product/prd.md#projects-and-repositories).

## Story: Start a project from a prompt

> As a builder, I want to start a project by typing what I want and nothing
> else, so that I am working on my app before I have thought about a
> repository, a cache or a server.

### A project is absent, provisioning, active, deleted or purged

It also knows how many of its four parts have been set up, how much work is
running in it, whether it mirrors to GitHub, how many days its last deletion
has lasted, and how often it was cloned and exported. A member, an outsider
and the sweeper act on it.

```quint
type Phase = Absent | Provisioning | Active | Deleted | Purged
type Actor = Member | Outsider | Sweeper
type Project = { phase: Phase, provisioned: int, running: int, mirrored: bool, daysDeleted: int, cloned: int, exported: int }

pure val initial: Project = { phase: Absent, provisioned: 0, running: 0, mirrored: false, daysDeleted: 0, cloned: 0, exported: 0 }
```

### A member creates a project from a name or a prompt, and nothing else is asked

```quint
pure def canCreate(p: Project, named: bool, prompted: bool, by: Actor): bool =
  by == Member and p.phase == Absent and (named or prompted)
pure def create(p: Project, named: bool, prompted: bool, by: Actor): Project = { ...p, phase: Provisioning }
```

### The repository, cache namespace, preview environment and first container are provisioned one after another, and the project is active once all four are there

The repository comes first, so it is there before anything that needs it.

```quint
pure val partsNeeded = 4

pure def hasRepository(p: Project): bool = p.provisioned >= 1
pure def whole(p: Project): bool = p.provisioned == partsNeeded

pure def canProvision(p: Project): bool = p.phase == Provisioning
pure def provision(p: Project): Project =
  val made = p.provisioned + 1
  { ...p, provisioned: made, phase: if (made >= partsNeeded) Active else Provisioning }
```

### Provisioning never waits on the member

No provisioning step has a sender or takes an answer: once created, a
project becomes active on its own, and nothing else can become of it on the
way.

```quint
pure def leadsToActive(p: Project, later: Project): bool = p.phase == Provisioning implies later.phase == Active

pure val fair_provision = "weak"

pure def stepProvisioningEndsActive(before: Project, after: Project): bool =
  before.phase == Provisioning implies (after.phase == Provisioning or after.phase == Active)
```

### A project still provisioning has a part yet to set up, an active or deleted one has had all four set up, and an absent one has none

The count is of parts that have been set up for the project, not of
containers and previews alive now. A container sleeps and is deleted, and a
preview expires, on its own schedule, as the containers and hosting specs
say, and is made again when work arrives. What a project keeps for as long
as it is active or deleted is its repository, its data and its mirror
setting.

```quint
pure def alwaysPartsFollowPhase(p: Project): bool =
  0 <= p.provisioned and p.provisioned <= partsNeeded and
  (p.phase == Provisioning implies p.provisioned < partsNeeded) and
  ((p.phase == Active or p.phase == Deleted) implies whole(p)) and
  (p.phase == Absent implies p.provisioned == 0)
```

### Only a member starts work, and only in an active project

An outsider and the sweeper are refused. Provisioning, the end of a piece
of work and the passing of days are the platform's own and have no sender.

```quint
pure def canStartWork(p: Project, by: Actor): bool = by == Member and p.phase == Active
pure def startWork(p: Project, by: Actor): Project = { ...p, running: p.running + 1 }

pure def canFinishWork(p: Project): bool = p.running > 0
pure def finishWork(p: Project): Project = { ...p, running: p.running - 1 }

pure def alwaysOnlyActiveRuns(p: Project): bool = p.running >= 0 and (p.phase != Active implies p.running == 0)
```

### A project created from a name or a prompt alone can be at work

```quint
pure def sometimesAtWork(p: Project): bool = p.phase == Active and p.running > 0
```

## Story: Keep my work mine

> As a builder, I want to clone, mirror, export and delete my project
> whenever I choose, so that nothing I make is locked inside VibeCloud.

### A member can clone the repository at any time from the day the project is active until it is purged

Nobody else can. A clone asks only for the repository, so it also works
while the other parts are still being provisioned, and for a deleted project
until the purge.

```quint
pure def canCloneRepository(p: Project, by: Actor): bool = by == Member and hasRepository(p)
pure def cloneRepository(p: Project, by: Actor): Project = { ...p, cloned: p.cloned + 1 }

pure def alwaysMemberCanClone(p: Project): bool =
  (p.phase == Active or p.phase == Deleted) implies canCloneRepository(p, Member)
```

### A member turns the mirror to their own GitHub on and off, and a mirrored project is reviewed there

VibeCloud then reports on the pull request there as a check. Without a
mirror a change is reviewed, and its checks are shown, in VibeCloud. A
mirror needs a repository to mirror.

```quint
type Surface = InVibeCloud | OnGitHub

pure def canStartMirror(p: Project, by: Actor): bool = by == Member and p.phase == Active and not(p.mirrored)
pure def startMirror(p: Project, by: Actor): Project = { ...p, mirrored: true }

pure def canStopMirror(p: Project, by: Actor): bool = by == Member and p.phase == Active and p.mirrored
pure def stopMirror(p: Project, by: Actor): Project = { ...p, mirrored: false }

pure def reviewSurface(p: Project): Surface = if (p.mirrored) OnGitHub else InVibeCloud
pure def reportsAsCheckOnGitHub(p: Project): bool = p.mirrored

pure def alwaysMirrorNeedsRepository(p: Project): bool = p.mirrored implies hasRepository(p)
```

### A member can export an active project whenever they ask

Nobody else can. Neither the mirror nor running work stands in its way.

```quint
pure def canExportProject(p: Project, by: Actor): bool = by == Member and p.phase == Active
pure def exportProject(p: Project, by: Actor): Project = { ...p, exported: p.exported + 1 }
```

### An export holds the repository, the data and a deploy file, and leaves none of them out

The deploy file is an `alchemy.run.ts` that deploys to the member's own
Cloudflare account.

```quint
type ExportPart = Repository | Data | DeployFile

pure val exportContents = Set(Repository, Data, DeployFile)

pure def lawExportLeavesNothingOut(part: ExportPart): bool = exportContents.contains(part)
```

### Deleting a project stops everything it runs at once and keeps its repository, its data and its mirror setting

Only a member deletes a project, and only an active one. What was set up
for it stays set up, its mirror setting stays as it was, and its 30 days
start at zero.

```quint
pure def canRemove(p: Project, by: Actor): bool = by == Member and p.phase == Active
pure def remove(p: Project, by: Actor): Project = { ...p, phase: Deleted, running: 0, daysDeleted: 0 }

pure def stepDeletingStopsEverything(before: Project, after: Project): bool =
  (before.phase == Active and after.phase == Deleted) implies
    (after.running == 0 and whole(after) and after.mirrored == before.mirrored and after.daysDeleted == 0)
```

### A deleted project's repository, data and mirror setting are kept for 30 days, unchanged until the purge

On no day before the purge does a deleted project lose anything that was
set up for it or have its mirror setting changed, and only the purge ever
takes a part away. Days pass only for a deleted project, and are counted no
further than the 30.

```quint
pure val retentionDays = 30
pure val daysValues = Set(1, 10, 30)

pure def atMost(a: int, b: int): int = if (a < b) a else b

pure def canElapse(p: Project, days: int): bool = days > 0 and p.phase == Deleted
pure def elapse(p: Project, days: int): Project =
  { ...p, daysDeleted: atMost(p.daysDeleted + days, retentionDays) }

pure def alwaysDaysWithinRetention(p: Project): bool = 0 <= p.daysDeleted and p.daysDeleted <= retentionDays

pure def stepKeptUntilPurged(before: Project, after: Project): bool =
  (after.provisioned < before.provisioned implies after.phase == Purged) and
  ((before.phase == Deleted and after.phase != Purged) implies
    (after.provisioned == before.provisioned and after.mirrored == before.mirrored))
```

### A member restores a deleted project within 30 days, and it comes back whole

Whole is every part set up and the mirror setting as it was. A container or
preview that ended in the meantime is made again when work arrives.

```quint
pure def canRestore(p: Project, by: Actor): bool =
  by == Member and p.phase == Deleted and p.daysDeleted < retentionDays
pure def restore(p: Project, by: Actor): Project = { ...p, phase: Active }

pure def stepRestoredWhole(before: Project, after: Project): bool =
  (before.phase == Deleted and after.phase == Active) implies
    (before.daysDeleted < retentionDays and whole(after) and after.mirrored == before.mirrored)
```

### After 30 days the sweeper purges a deleted project, and a purged project is gone for ever

Only the sweeper purges, and never earlier. It does not leave the project
deleted: once the 30 days are up the project can no longer be restored, and
the purge is what becomes of it. The purge takes everything that was set up
for it and its mirror setting, and nothing happens to a purged project
again.

```quint
pure def canPurge(p: Project, by: Actor): bool =
  by == Sweeper and p.phase == Deleted and p.daysDeleted >= retentionDays
pure def purge(p: Project, by: Actor): Project = { ...p, phase: Purged, provisioned: 0, mirrored: false }

pure def alwaysPurgedAfterRetention(p: Project): bool =
  p.phase == Purged implies (p.daysDeleted >= retentionDays and p.provisioned == 0 and not(p.mirrored))

pure def stepPurgedIsForEver(before: Project, after: Project): bool = before.phase == Purged implies after == before

pure def leadsToPurged(p: Project, later: Project): bool =
  (p.phase == Deleted and p.daysDeleted >= retentionDays) implies later.phase == Purged

pure val fair_purge = "weak"
```

### A deleted project can come back with its mirror, and one left alone after an export is purged

```quint
pure def sometimesRestored(p: Project): bool = p.phase == Active and p.daysDeleted > 0 and p.mirrored

pure def sometimesPurged(p: Project): bool = p.phase == Purged and p.exported > 0

pure val eval_witness_sometimesRestored =
  (("create", false, true, Member), ("provision", Member), ("provision", Member), ("provision", Member), ("provision", Member),
   ("startMirror", Member), ("remove", Member), ("elapse", 10, Member), ("restore", Member))

pure val eval_witness_sometimesPurged =
  (("create", true, false, Member), ("provision", Member), ("provision", Member), ("provision", Member), ("provision", Member),
   ("exportProject", Member), ("remove", Member), ("elapse", 30, Sweeper), ("purge", Sweeper))
```
