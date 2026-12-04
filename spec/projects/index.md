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

On screen, a prompt typed on the home page before sign-up is kept through
sign-up and never asked for again: once the person has connected their
agent, the project is made from it and opens in its chat, with the prompt as
the first message.

### A project is absent, provisioning, active, deleted or purged

A builder is a member whose role may Build in identity's table: an Owner, an
Admin or a Developer. A Member is any other seated member, such as Billing,
who may clone but not build. A project also knows
whether it was made from a prompt, whether its PRD holds that prompt, how
many stories its first thread wrote there, the name a builder last gave
it, if any, and whether its organization's wallet holds money, which it does
from the day the organization is made with its trial credit.

```quint
type Phase = Absent | Provisioning | Active | Deleted | Purged
type Actor = Owner | Admin | Developer | Member | Outsider | Sweeper
type Origin = Named | Prompted | Imported
type Export = { repository: bool, data: bool, deployFile: bool, made: bool }
type Project = { name: str, phase: Phase, provisioned: int, running: int, mirrored: bool, deployed: bool, serving: bool, funded: bool, daysDeleted: int, exported: Export, keptPrompt: bool, fromPrompt: bool, prdHoldsPrompt: bool, prdStories: int }

pure val initial: Project = {
  name: "", phase: Absent, provisioned: 0, running: 0, mirrored: false, deployed: false, serving: false, funded: true, daysDeleted: 0,
  exported: { repository: false, data: false, deployFile: false, made: false }, keptPrompt: false,
  fromPrompt: false, prdHoldsPrompt: false, prdStories: 0
}

pure def builds(by: Actor): bool = by == Owner or by == Admin or by == Developer
```

### A prompt typed before sign-up is kept, and the person's first project can be made from it with nothing else asked

```quint
pure def canKeepPrompt(p: Project, by: Actor): bool = by == Outsider and p.phase == Absent
pure def keepPrompt(p: Project, by: Actor): Project = { ...p, keptPrompt: true }

pure def sometimesMadeFromKeptPrompt(p: Project): bool = p.phase == Active and p.keptPrompt

pure val eval_witness_sometimesMadeFromKeptPrompt =
  (("keepPrompt", Outsider), ("create", Prompted, Developer),
   ("provision", Developer), ("provision", Developer), ("provision", Developer), ("provision", Developer))
```

### A builder creates a project from a name, a prompt or an existing repository, and nothing else is asked

An imported repository is checked as any push is. The project remembers
whether it was made from a prompt, and its PRD holds nothing yet.

```quint
pure def canCreate(p: Project, origin: Origin, by: Actor): bool = builds(by) and p.phase == Absent
pure def create(p: Project, origin: Origin, by: Actor): Project =
  { ...p, phase: Provisioning, fromPrompt: origin == Prompted, prdHoldsPrompt: false, prdStories: 0 }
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
way. Provisioning, the end of a piece of work, the passing of days and the
wallet emptying, filling and stopping production are the platform's own and
have no sender.

```quint
pure def leadsToActive(p: Project, later: Project): bool = p.phase == Provisioning implies later.phase == Active

pure val fair_provision = "weak"

pure def stepProvisioningEndsActive(before: Project, after: Project): bool =
  before.phase == Provisioning implies (after.phase == Provisioning or after.phase == Active)
```

### A project still provisioning has a part yet to set up, an active or deleted one has had all four set up, and an absent one has none

The count is of parts that have been set up for the project, not of
containers and previews alive now.

```quint
pure def alwaysPartsFollowPhase(p: Project): bool =
  0 <= p.provisioned and p.provisioned <= partsNeeded and
  (p.phase == Provisioning implies p.provisioned < partsNeeded) and
  ((p.phase == Active or p.phase == Deleted) implies whole(p)) and
  (p.phase == Absent implies p.provisioned == 0)
```

### Only a builder starts work, and only in an active project

```quint
pure def canStartWork(p: Project, by: Actor): bool = builds(by) and p.phase == Active
pure def startWork(p: Project, by: Actor): Project =
  val writesPrd = p.fromPrompt and p.prdStories == 0
  { ...p, running: p.running + 1, prdHoldsPrompt: p.prdHoldsPrompt or writesPrd,
    prdStories: if (writesPrd) 1 else p.prdStories }

pure def canFinishWork(p: Project): bool = p.running > 0
pure def finishWork(p: Project): Project = { ...p, running: p.running - 1 }

pure def alwaysOnlyActiveRuns(p: Project): bool = p.running >= 0 and (p.phase != Active implies p.running == 0)
```

### A project made from a prompt starts with a PRD section holding the prompt and one story, written by its first thread

The story comes with its rules. The first thread writes them as it starts; a
project made from a name or a repository has no such section.

```quint
pure def alwaysPromptedPrdHasOneStory(p: Project): bool =
  (p.prdHoldsPrompt implies p.fromPrompt) and p.prdStories == (if (p.prdHoldsPrompt) 1 else 0)

pure def stepFirstThreadWritesThePrd(before: Project, after: Project): bool =
  (before.fromPrompt and after.running > before.running) implies
    (after.prdHoldsPrompt and after.prdStories == 1)

pure def sometimesPrdFromThePrompt(p: Project): bool = p.prdHoldsPrompt and p.running > 0

pure val eval_witness_sometimesPrdFromThePrompt =
  (("create", Prompted, Developer), ("provision", Developer), ("provision", Developer), ("provision", Developer),
   ("provision", Developer), ("startWork", Developer))
```

### A builder renames an active project, and its addresses, repository and history stay as they were

A rename changes the project's name and nothing else, and nothing but a
rename changes it. On screen this is Rename beside the name at the top of
the project's settings, which only a builder sees.

```quint
pure val newNameValues = Set("Recipes", "Recipe box")

pure def canRename(p: Project, newName: str, by: Actor): bool = builds(by) and p.phase == Active and newName != ""
pure def rename(p: Project, newName: str, by: Actor): Project = { ...p, name: newName }

pure def stepRenameChangesOnlyTheName(before: Project, via: str, after: Project): bool =
  (via == "rename" implies after == { ...before, name: after.name }) and
  (after.name != before.name implies via == "rename")

pure def sometimesRenamed(p: Project): bool = p.phase == Active and p.name != ""

pure val eval_witness_sometimesRenamed =
  (("create", Named, Developer), ("provision", Developer), ("provision", Developer), ("provision", Developer),
   ("provision", Developer), ("rename", "Recipe box", Developer))
```

### Only an active project that a builder has deployed serves its site

A builder deploys an active project unless its production is stopped for an
empty wallet
([Hosting](../hosting/index.md#while-production-is-stopped-no-deploy-rollback-or-database-restore-runs-and-while-builds-are-paused-nothing-with-a-monthly-fee-starts)).

```quint
pure def productionStopped(p: Project): bool = p.phase == Active and p.deployed and not(p.serving)

pure def canDeploy(p: Project, by: Actor): bool = builds(by) and p.phase == Active and not(productionStopped(p))
pure def deploy(p: Project, by: Actor): Project = { ...p, deployed: true, serving: true }

pure def alwaysOnlyActiveServes(p: Project): bool = p.serving implies (p.phase == Active and p.deployed)
```

### The wallet empties and fills again in Billing, production stops after the wallet has been empty 72 hours, and a top-up brings it back

Whether the organization's wallet holds money is
[Billing](../billing/index.md#production-stays-up-until-the-wallet-is-empty-and-for-72-hours-after-then-stops)'s,
and so is the timing: production keeps serving through the 72 hours after
the wallet empties, then stops. When the wallet holds money again, an active
deployed project serves its site again.

```quint
pure def canEmptyWallet(p: Project): bool = p.funded and p.phase != Purged
pure def emptyWallet(p: Project): Project = { ...p, funded: false }

pure def canFillWallet(p: Project): bool = not(p.funded) and p.phase != Purged
pure def fillWallet(p: Project): Project = { ...p, funded: true, serving: p.phase == Active and p.deployed }

pure def canStopProduction(p: Project): bool = p.phase == Active and p.serving and not(p.funded)
pure def stopProduction(p: Project): Project = { ...p, serving: false }
```

### A project is deployed only once it has been active

Discovered by the proof: without it, a project still provisioning could
count as deployed, and become active with its production stopped while the
wallet holds money.

```quint
pure def alwaysDeployedOnlyOnceActive(p: Project): bool =
  (p.phase == Absent or p.phase == Provisioning) implies not(p.deployed)
```

### A deployed active project's production is stopped only while the wallet is empty

```quint
pure def alwaysStoppedOnlyForAnEmptyWallet(p: Project): bool = productionStopped(p) implies not(p.funded)
```

### Only a top-up brings an active project's stopped production back

A deploy does not, and a project restored with its wallet empty waits for the
top-up too.

```quint
pure def stepOnlyATopUpRestartsProduction(before: Project, via: str, after: Project): bool =
  (productionStopped(before) and after.serving) implies via == "fillWallet"
```

### A project created from a name or a prompt alone can be at work

```quint
pure def sometimesAtWork(p: Project): bool = p.phase == Active and p.running > 0
```

## Story: Keep my work mine

> As a builder, I want to clone, mirror and export my project whenever I
> choose, and an Owner or Admin to delete it when we are done with it, so
> that nothing I make is locked inside VibeCloud.

On screen, cloning, the mirror and the export are in the project's settings
under Code, where the mirror is labeled "Sync to GitHub", and deleting is
under Delete, which only an Owner or Admin sees. An Owner or Admin restores
a deleted project from the deleted projects listed on the projects page,
which only they see, whether a person deleted it or VibeCloud did because its
production stayed stopped for an empty wallet.

### A member can clone the repository from the moment it is set up until the project is purged

Nobody else can.

```quint
pure def canCloneRepository(p: Project, by: Actor): bool = (builds(by) or by == Member) and hasRepository(p)
pure def cloneRepository(p: Project, by: Actor): Project = p

pure def alwaysCloneWindow(p: Project): bool =
  ((p.phase == Active or p.phase == Deleted or (p.phase == Provisioning and hasRepository(p))) implies
    canCloneRepository(p, Member)) and
  ((p.phase == Absent or p.phase == Purged) implies not(canCloneRepository(p, Member)))
```

### A builder turns the mirror to their own GitHub on and off, and a mirrored project is reviewed there

VibeCloud reports on the pull request there as a check; without a mirror a
change is reviewed in VibeCloud. A mirror needs a repository to mirror.

```quint
type Surface = InVibeCloud | OnGitHub

pure def canStartMirror(p: Project, by: Actor): bool = builds(by) and p.phase == Active and not(p.mirrored)
pure def startMirror(p: Project, by: Actor): Project = { ...p, mirrored: true }

pure def canStopMirror(p: Project, by: Actor): bool = builds(by) and p.phase == Active and p.mirrored
pure def stopMirror(p: Project, by: Actor): Project = { ...p, mirrored: false }

pure def reviewSurface(p: Project): Surface = if (p.mirrored) OnGitHub else InVibeCloud

pure def alwaysMirrorNeedsRepository(p: Project): bool = p.mirrored implies hasRepository(p)
```

### A builder can export an active project whenever they ask

Nobody else can. Neither the mirror nor running work stands in its way.

```quint
pure def canExportProject(p: Project, by: Actor): bool = builds(by) and p.phase == Active
pure def exportProject(p: Project, by: Actor): Project =
  { ...p, exported: { repository: true, data: true, deployFile: true, made: true } }
```

### An export holds the repository, the data and a deploy file, and leaves none of them out

The deploy file is an `alchemy.run.ts` that deploys to the member's own
Cloudflare account.

```quint
pure def alwaysExportWhole(p: Project): bool =
  p.exported.made implies (p.exported.repository and p.exported.data and p.exported.deployFile)
```

### An Owner or Admin deletes an active project, which stops everything it runs at once and keeps its repository, its data and its mirror setting

A Developer cannot delete a project. Deleting is the Owner's or Admin's own
passkey step when deletions are on their approval list, as they are by
default, and nobody else approves it for them
([Approvals](../approvals/index.md#a-persons-own-risky-action-on-the-approval-list-goes-ahead-only-after-their-passkey-in-a-session)).

```quint
pure def canRemove(p: Project, by: Actor): bool = (by == Owner or by == Admin) and p.phase == Active
pure def remove(p: Project, by: Actor): Project = { ...p, phase: Deleted, running: 0, serving: false, daysDeleted: 0 }

pure def stepDeletingStopsEverything(before: Project, after: Project): bool =
  (before.phase == Active and after.phase == Deleted) implies
    (after.running == 0 and not(after.serving) and whole(after) and after.mirrored == before.mirrored and after.daysDeleted == 0)
```

### Closing the organization deletes each of its projects at once, and each is kept 30 days as any deleted project is

Only an Owner closes the organization. A project still provisioning
becomes active first, since provisioning never waits.

```quint
pure def canRemoveWithOrganization(p: Project, by: Actor): bool = by == Owner and p.phase == Active
pure def removeWithOrganization(p: Project, by: Actor): Project = remove(p, by)

pure val eval_witness_canRemoveWithOrganization =
  (("create", Named, Owner), ("provision", Owner), ("provision", Owner), ("provision", Owner), ("provision", Owner),
   ("removeWithOrganization", Owner))
```

### VibeCloud deletes a project whose production stayed stopped for an empty wallet for 30 days, and keeps it 30 days as any deleted project

Billing counts the 30 days from the day production stopped
([Billing](../billing/index.md#stopped-production-is-kept-for-30-days-a-top-up-in-that-time-brings-it-back-and-after-that-the-project-is-deleted)),
and the sweeper then deletes the project as a person's deletion would: it
stops everything the project runs and keeps its repository, its data and its
mirror setting. After that a top-up alone does not bring it back; an Owner
or Admin restores it.

```quint
pure def canDeleteStoppedProduction(p: Project, by: Actor): bool =
  by == Sweeper and productionStopped(p) and not(p.funded)
pure def deleteStoppedProduction(p: Project, by: Actor): Project = remove(p, by)

pure def sometimesDeletedForAnEmptyWallet(p: Project): bool = p.phase == Deleted and p.deployed and not(p.funded)

pure val eval_witness_sometimesDeletedForAnEmptyWallet =
  (("create", Named, Developer), ("provision", Developer), ("provision", Developer), ("provision", Developer),
   ("provision", Developer), ("deploy", Developer), ("emptyWallet", Sweeper), ("stopProduction", Sweeper),
   ("deleteStoppedProduction", Sweeper))
```

### A deleted project's repository, data and mirror setting are kept for 30 days, unchanged until the purge

Only the purge ever takes a part away.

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

### An Owner or an Admin restores a deleted project within 30 days, and it comes back whole

A Developer cannot restore a project, as they cannot delete one. Whole is
every part set up and the mirror setting as it was. A deployed site is
served again at once if the organization's wallet holds money, else with the
next top-up
([Billing](../billing/index.md#stopped-production-is-kept-for-30-days-a-top-up-in-that-time-brings-it-back-and-after-that-the-project-is-deleted)).
A container that ended in the meantime is made again when work arrives.

```quint
pure def canRestore(p: Project, by: Actor): bool =
  (by == Owner or by == Admin) and p.phase == Deleted and p.daysDeleted < retentionDays
pure def restore(p: Project, by: Actor): Project = { ...p, phase: Active, serving: p.deployed and p.funded }

pure def stepRestoredWhole(before: Project, after: Project): bool =
  (before.phase == Deleted and after.phase == Active) implies
    (before.daysDeleted < retentionDays and whole(after) and after.mirrored == before.mirrored and
     after.serving == (before.deployed and before.funded))
```

### After 30 days the sweeper purges a deleted project, and a purged project is gone for ever

```quint
pure def canPurge(p: Project, by: Actor): bool =
  by == Sweeper and p.phase == Deleted and p.daysDeleted >= retentionDays
pure def purge(p: Project, by: Actor): Project =
  { ...p, phase: Purged, provisioned: 0, mirrored: false, deployed: false, serving: false }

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

pure def sometimesPurged(p: Project): bool = p.phase == Purged and p.exported.made

pure val eval_witness_sometimesRestored =
  (("create", Prompted, Developer), ("provision", Developer), ("provision", Developer), ("provision", Developer), ("provision", Developer),
   ("startMirror", Developer), ("remove", Admin), ("elapse", 10, Developer), ("restore", Admin))

pure val eval_witness_sometimesPurged =
  (("create", Named, Developer), ("provision", Developer), ("provision", Developer), ("provision", Developer), ("provision", Developer),
   ("exportProject", Developer), ("remove", Admin), ("elapse", 30, Sweeper), ("purge", Sweeper))
```

### A project VibeCloud deleted for an empty wallet can be restored, and waits for a top-up to serve again

```quint
pure def sometimesRestoredAwaitingATopUp(p: Project): bool = productionStopped(p) and p.daysDeleted > 0

pure val eval_witness_sometimesRestoredAwaitingATopUp =
  (("create", Named, Developer), ("provision", Developer), ("provision", Developer), ("provision", Developer),
   ("provision", Developer), ("deploy", Developer), ("emptyWallet", Sweeper), ("stopProduction", Sweeper),
   ("deleteStoppedProduction", Sweeper), ("elapse", 10, Sweeper), ("restore", Owner))
```
