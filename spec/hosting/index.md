# Hosting

One app's environments: a preview for each of its threads, production and
its database, a long-running service, the secrets each environment
receives, and a custom domain. Versions are numbered in the order they were
pushed, and 0 means none. Threads are numbered from 1. Times are whole days.
Why: [PRD, Hosting](../product/prd.md#hosting).

## Story: Preview every change

> As a builder, I want every change I push to appear at a preview address
> once its checks pass, and the preview to go away by itself when I stop, so
> that I can show work without managing an environment.

### An app has a newest pushed version, a newest checked version, a production version and every version production has run

It also knows which thread pushed last and which thread the checked version
came from; which version main holds and which threads were merged to it;
whether the project is mirrored to GitHub and which threads are marked Can't
merge; whether a production approval is
pending or given, which role gave it, how many requests were declined and
how many deploys failed; today; which threads have a preview, whether each is live and on which
day it was last deployed, and how many times a preview was opened; which database it has, how many changes that has
taken, the restore points taken and a restored copy waiting to be swapped
in; how often production was rolled back; which fixed fees were accepted and
where its long-running service stands; the names of the secrets each
environment receives; its custom domain's name and where it stands; whether
its builds are paused and whether production is stopped for an empty wallet;
and how many entries it added to the organization's record. A new app's
database is SQLite.

```quint
import identity as I from "../identity"
type Role = Owner | Admin | Developer | Billing | Reviewer
type Approval = NoApproval | Pending | Given
type PreviewState = NoPreview | Live | Lapsed
type ThreadPreview = { state: PreviewState, deployed: int }
type Engine = Sqlite | Postgres
type RestorePoint = { taken: int, changes: int }
type FixedFee = PostgresFee | DomainFee | ServiceFee
type Service = NoService | Running | Asleep
type Domain = NoDomain | AwaitingRecord | Serving | RenewalDue
type App = {
  pushed: int, newestThread: int, checked: int, checkedThread: int, production: int, shipped: List[int],
  main: int, merged: List[int], mirrored: bool, cantMerge: List[int], approval: Approval, approver: Role, refusals: int, failedDeploys: int,
  day: int, threads: List[int], previews: int -> ThreadPreview, previewOpens: int,
  engine: Engine, database: int, points: List[RestorePoint], copy: int, rollbacks: int,
  fees: Set[FixedFee], service: Service,
  previewSecrets: Set[str], productionSecrets: Set[str], domain: Domain, hostname: str,
  paused: bool, stopped: bool, recorded: int
}

pure val initial: App = {
  pushed: 0, newestThread: 0, checked: 0, checkedThread: 0, production: 0, shipped: List(),
  main: 0, merged: List(), mirrored: false, cantMerge: List(), approval: NoApproval, approver: Developer, refusals: 0, failedDeploys: 0,
  day: 0, threads: List(), previews: Map(), previewOpens: 0,
  engine: Sqlite, database: 0, points: List(), copy: -1, rollbacks: 0,
  fees: Set(), service: NoService,
  previewSecrets: Set(), productionSecrets: Set(), domain: NoDomain, hostname: "",
  paused: false, stopped: false, recorded: 0
}

pure val noPreview: ThreadPreview = { state: NoPreview, deployed: 0 }
pure def previewOf(thread: int, a: App): ThreadPreview = a.previews.getOr(thread, noPreview)
```

### Every push is a new version from its thread, and the newest push is deployed to that thread's preview when its checks pass

It becomes the checked version, from that thread. An approval asked for an
older version is dropped: a newly checked version needs its own. A push
leaves its thread's Can't merge mark as it was.

```quint
pure val threadValues = Set(1, 2)

pure def push(a: App, thread: int): App = { ...a, pushed: a.pushed + 1, newestThread: thread }

pure def canPassChecks(a: App): bool = a.checked < a.pushed
pure def passChecks(a: App): App = {
  ...a, checked: a.pushed, checkedThread: a.newestThread, approval: NoApproval,
  threads: if (a.threads.includes(a.newestThread)) a.threads else a.threads.append(a.newestThread),
  previews: a.previews.put(a.newestThread, { state: Live, deployed: a.day })
}
```

### A rebase is a push, and only a rebase clears its thread's Can't merge mark

Its agent rebases a thread marked Can't merge on main when the person asks
([Chat](../chat/index.md#a-thread-whose-merge-conflicts-with-main-stays-ready-for-review-marked-cant-merge-until-its-agent-rebases-it-on-request)):
the result is a new version from that thread, and its mark is cleared.
Steering a marked thread pushes too, and leaves the mark.

```quint
pure def canRebase(a: App, thread: int): bool = a.cantMerge.includes(thread)
pure def rebase(a: App, thread: int): App =
  { ...a, pushed: a.pushed + 1, newestThread: thread, cantMerge: a.cantMerge.select(t => t != thread) }

pure def stepOnlyARebaseClearsCantMerge(before: App, via: str, after: App): bool =
  before.cantMerge.every(t => after.cantMerge.includes(t) or via == "rebase") and
  (via == "rebase" implies
    (after.pushed == before.pushed + 1 and not(after.cantMerge.includes(after.newestThread)) and
     after.cantMerge.every(t => before.cantMerge.includes(t))))
```

### Days pass, and a preview was last deployed on a day that has come

A day ends an open approval: see "An approval lasts one day".

```quint
pure val previewDays = 7
pure val daysValues = Set(1, 7, 31)
pure val eval_refuse_canElapse = { days: 0 }

pure def canElapse(a: App, days: int): bool = days > 0
pure def elapse(a: App, days: int): App = { ...a, day: a.day + days, approval: NoApproval }

pure def alwaysDeploysAreInThePast(a: App): bool =
  a.day >= 0 and a.threads.every(t => 0 <= previewOf(t, a).deployed and previewOf(t, a).deployed <= a.day)
```

### A preview expires seven days after its last deploy, and never sooner

```quint
pure def isLive(a: App, thread: int): bool = previewOf(thread, a).state == Live
pure def isStale(a: App, thread: int): bool = a.day - previewOf(thread, a).deployed >= previewDays

pure def canExpirePreview(a: App, thread: int): bool = isLive(a, thread) and isStale(a, thread)
pure def expirePreview(a: App, thread: int): App =
  { ...a, previews: a.previews.put(thread, { ...previewOf(thread, a), state: Lapsed }) }

pure def stepPreviewExpiresOnlyWhenStale(before: App, after: App): bool =
  before.threads.every(t => (isLive(before, t) and previewOf(t, after).state == Lapsed) implies isStale(before, t))
```

### Deploying again revives the preview and starts its seven days again

```quint
pure def stepDeployRevives(before: App, after: App): bool =
  after.checked > before.checked implies previewOf(before.newestThread, after) == { state: Live, deployed: after.day }
```

### Each thread has its own preview at its own address, and a deploy from one thread never changes another thread's preview

A thread has a preview once one of its pushes passed its checks, and an app
has one exactly when one of its versions has. The preview is live, or was
deleted when it expired; the next deploy from its thread creates it again at
the same address.

```quint
pure def alwaysEachThreadKeepsItsPreview(a: App): bool =
  ((a.checked > 0) iff (a.threads.length() > 0)) and a.threads.every(t => previewOf(t, a).state != NoPreview)

pure def stepPreviewsStay(before: App, after: App): bool = before.threads.every(t => after.threads.includes(t))

pure def stepADeployLeavesOtherThreadsAlone(before: App, via: str, after: App): bool =
  via == "passChecks" implies
    before.threads.every(t => t != before.newestThread implies previewOf(t, after) == previewOf(t, before))
```

### A live preview opens only for a signed-in member whose role holds Preview

A preview address is not public. It opens for a person signed in to the
project's organization whose row of the permission table holds Preview
([Identity](../identity/index.md#each-role-may-do-what-its-row-of-the-permission-table-says-and-nothing-else)),
and the web app offers a preview link only to them. Anyone else, a
signed-out visitor, an invited person who has not accepted, a removed
member, a Reviewer on the share link or staff, is asked to sign in or is
refused, and an expired preview opens for nobody until its thread deploys
again. Opening one only counts it.

```quint
pure def mayOpenPreview(viewer: I::Role): bool = I::may(viewer, I::Preview)

pure def canOpenPreview(a: App, thread: int, viewer: I::Role): bool =
  a.threads.includes(thread) and isLive(a, thread) and mayOpenPreview(viewer)
pure def openPreview(a: App, thread: int, viewer: I::Role): App = { ...a, previewOpens: a.previewOpens + 1 }
```

### A member opens a live preview

```quint
pure def sometimesAPreviewWasOpened(a: App): bool = a.previewOpens > 0

pure val eval_witness_sometimesAPreviewWasOpened =
  (("push", 1, Developer), ("passChecks", Developer), ("openPreview", 1, I::Developer, Developer))
```

### A preview left seven days is expired

The sweeper does not leave it live: the next thing that happens to it is a
new deploy or its end.

```quint
pure def leadsToPreviewExpired(a: App, later: App): bool =
  a.threads.every(t => (isLive(a, t) and isStale(a, t)) implies
    (not(isLive(later, t)) or previewOf(t, later).deployed > previewOf(t, a).deployed))

pure val fair_expirePreview = "weak"
```

### A preview nobody deploys to expires

```quint
pure def sometimesPreviewLapsed(a: App): bool = a.threads.some(t => previewOf(t, a).state == Lapsed)
```

### Two threads have live previews at once

```quint
pure def sometimesTwoPreviewsLive(a: App): bool = a.threads.select(t => isLive(a, t)).length() >= 2

pure val eval_witness_sometimesTwoPreviewsLive = (
  ("push", 1, Developer), ("passChecks", Developer), ("push", 2, Developer), ("passChecks", Developer)
)
```

## Story: Ship to production safely

> As an owner, I want production to take only a version whose checks passed
> and that an Owner or Admin approved, so that nothing reaches my users by
> accident.

A thread's checked version can go to production before the thread is
merged. The deploy then merges it, and the request and its approval say so
("Merge and deploy …"): an approved deploy is the person's merge
([Chat](../chat/index.md#the-person-merges-a-thread-that-is-ready-for-review-the-project-chat-only-with-auto-merge-on-and-checks-passed)).
A thread's own version is offered only while the person could merge it
now: it is ready for review
([Chat](../chat/index.md#the-person-merges-a-thread-that-is-ready-for-review-the-project-chat-only-with-auto-merge-on-and-checks-passed)),
not marked Can't merge, and the project is not mirrored to GitHub. A merged
or closed thread's own version is no longer offered: production then takes
main's checked version, which holds every merged change. In a project
mirrored to GitHub the person merges on the thread's pull request there
([Chat](../chat/index.md#in-a-project-mirrored-to-github-the-person-merges-on-the-threads-pull-request-there-and-auto-merge-and-merge-all-ready-are-off-while-the-mirror-is-on)),
so production takes main's checked version once that pull request has
merged, and a deploy never merges past the pull request. A merge that
conflicts with main at deploy time fails the deploy: production, main and
the database stay as they were, the thread is marked Can't merge and the
approval is spent.

### A version is offered for production only while it can reach main

It is offered when its thread is merged already, or, in a project not
mirrored to GitHub, when its thread is not marked Can't merge.

```quint
pure def offered(a: App): bool =
  a.merged.includes(a.checkedThread) or (not(a.mirrored) and not(a.cantMerge.includes(a.checkedThread)))
```

### An Owner, an Admin or a Developer asks for the checked version to go to production

Only when it is newer than production, it is offered, no approval is
already open and production is not stopped.

```quint
pure def mayBuild(who: Role): bool = who == Owner or who == Admin or who == Developer
pure def mayApprove(who: Role): bool = who == Owner or who == Admin

pure def canRequestApproval(a: App, by: Role): bool =
  mayBuild(by) and a.approval == NoApproval and a.checked > a.production and offered(a) and not(a.stopped)
pure def requestApproval(a: App, by: Role): App = { ...a, approval: Pending }
```

### Only an Owner or an Admin approves a pending request

```quint
pure def canApprove(a: App, by: Role): bool = mayApprove(by) and a.approval == Pending
pure def approve(a: App, by: Role): App = { ...a, approval: Given, approver: by }
```

### An Owner or an Admin can decline a pending request, which can then be asked again

Declining closes the request and counts it (the model calls this refusing).
Production does not change, and the same version can be asked for again.

```quint
pure def canRefuseApproval(a: App, by: Role): bool = mayApprove(by) and a.approval == Pending
pure def refuseApproval(a: App, by: Role): App = { ...a, approval: NoApproval, refusals: a.refusals + 1 }

pure def sometimesAskedAgain(a: App): bool = a.approval == Pending and a.refusals >= 1

pure val eval_witness_sometimesAskedAgain = (("push", 1, Developer), ("passChecks", Developer),
  ("requestApproval", Developer), ("refuseApproval", Admin), ("requestApproval", Developer))
```

### An approval lasts one day

A request nobody answered and an approval nobody used are both closed when a
day passes. Production then needs a new request.

```quint
pure def stepApprovalLastsADay(before: App, via: str, after: App): bool =
  via == "elapse" implies after.approval == NoApproval
```

### Production takes the checked version once its approval is given

Unless production is stopped for an empty wallet. The version joins the
ones production has run, and the approval is used up.
In the same step the version's thread is merged to main, unless it was merged
already, and main then holds the version production runs.

```quint
pure def canPromote(a: App): bool = a.approval == Given and not(a.stopped)
pure def promote(a: App): App = {
  ...a, production: a.checked, shipped: a.shipped.append(a.checked), approval: NoApproval, recorded: a.recorded + 1,
  main: a.checked, merged: if (a.merged.includes(a.checkedThread)) a.merged else a.merged.append(a.checkedThread)
}

pure val weight_requestApproval = 4
pure val weight_approve = 4
pure val weight_promote = 4
```

### A deploy to production that fails leaves production on the version it ran and its database as it was, and spends its approval

A version can fail to start, or its migration can fail. Production keeps
serving the version it ran, and nothing joins the versions it has run. A
migration the deploy began is undone from the restore point taken before
it, so the database holds every change it held before the deploy. The
deploy is all or nothing: its thread is not merged and main stays as it
was. The approval is used up, so a retry needs a new request and a new
approval. The failure and its reason are recorded in Team › Activity
([below](#every-production-deploy-rollback-and-secret-change-is-recorded-once))
and shown on Ship until the next deploy. A deploy whose merge conflicts with
main fails the same way
([below](#a-deploy-whose-merge-conflicts-with-main-fails-marks-its-thread-cant-merge-and-spends-its-approval)).

```quint
pure def canFailPromote(a: App): bool = a.approval == Given and not(a.stopped)
pure def failPromote(a: App): App =
  { ...a, approval: NoApproval, failedDeploys: a.failedDeploys + 1, recorded: a.recorded + 1 }

pure def failedDeploy(via: str): bool = via == "failPromote" or via == "failMerge"

pure def stepAFailedDeployChangesNothingButSpendsItsApproval(before: App, via: str, after: App): bool =
  (failedDeploy(via) implies
    (after.production == before.production and after.shipped == before.shipped and
     after.main == before.main and after.merged == before.merged and
     after.database == before.database and after.points == before.points and
     after.approval == NoApproval and after.failedDeploys == before.failedDeploys + 1)) and
  (after.failedDeploys != before.failedDeploys implies failedDeploy(via))

pure def alwaysFailedDeploysAreCounted(a: App): bool = a.failedDeploys >= 0

pure def sometimesShippedAfterAFailedDeploy(a: App): bool =
  a.failedDeploys >= 1 and a.production > 0 and a.production == a.checked

pure val eval_witness_sometimesShippedAfterAFailedDeploy = (
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Admin),
  ("failPromote", Admin), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner)
)
```

### A deploy whose merge conflicts with main fails, marks its thread Can't merge and spends its approval

Its thread's version is no longer offered until its agent rebases it.

```quint
pure def canFailMerge(a: App): bool = a.approval == Given and not(a.stopped) and not(a.merged.includes(a.checkedThread))
pure def failMerge(a: App): App = {
  ...a, approval: NoApproval, failedDeploys: a.failedDeploys + 1, recorded: a.recorded + 1,
  cantMerge: if (a.cantMerge.includes(a.checkedThread)) a.cantMerge else a.cantMerge.append(a.checkedThread)
}

pure def stepAConflictMarksItsThread(before: App, via: str, after: App): bool =
  via == "failMerge" implies (after.cantMerge.includes(before.checkedThread) and not(offered(after)))

pure def sometimesConflictAtDeploy(a: App): bool =
  a.cantMerge.includes(a.checkedThread) and a.failedDeploys >= 1 and a.production == 0

pure val eval_witness_sometimesConflictAtDeploy = (
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Admin),
  ("failMerge", Admin)
)
```

### A thread marked Can't merge is not merged

```quint
pure def alwaysCantMergeIsUnmerged(a: App): bool = a.cantMerge.every(t => not(a.merged.includes(t)))
```

### A builder turns the mirror to GitHub on and off, and turning it on closes an open approval for a thread that is not merged

([Projects](../projects/index.md#a-builder-turns-the-mirror-to-their-own-github-on-and-off-and-a-mirrored-project-is-reviewed-there))

```quint
pure def canSetMirrored(a: App, on: bool, by: Role): bool = mayBuild(by) and on != a.mirrored
pure def setMirrored(a: App, on: bool, by: Role): App = {
  ...a, mirrored: on,
  approval: if (on and not(a.merged.includes(a.checkedThread))) NoApproval else a.approval
}
```

### In a project mirrored to GitHub a thread is merged on its pull request, and main then holds its checked version

Only a thread with a preview, not marked Can't merge, and not merged yet.

```quint
pure def canMergePullRequest(a: App, thread: int): bool =
  a.mirrored and a.threads.includes(thread) and not(a.merged.includes(thread)) and
  not(a.cantMerge.includes(thread))
pure def mergePullRequest(a: App, thread: int): App = {
  ...a, merged: a.merged.append(thread), main: if (thread == a.checkedThread) a.checked else a.main
}

pure def sometimesShippedFromAPullRequest(a: App): bool =
  a.mirrored and a.production > 0 and a.production == a.main and a.merged.includes(a.checkedThread)

pure val eval_witness_sometimesShippedFromAPullRequest = (
  ("setMirrored", true, Developer), ("push", 1, Developer), ("passChecks", Developer),
  ("mergePullRequest", 1, Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner)
)
```

### A deploy to production merges its thread to main first, and production then runs main

In a project mirrored to GitHub a deploy never merges: its thread was merged
on its pull request. Nothing else in hosting merges a thread or moves main
but a pull request merged in a mirrored project: a rollback leaves main as
it is, and so does a deploy that fails.

```quint
pure def stepDeployMergesItsThread(before: App, via: str, after: App): bool =
  (via == "promote" implies
    (after.main == after.production and after.production == before.checked and
     after.merged.includes(before.checkedThread))) and
  ((via == "promote" and before.mirrored) implies after.merged == before.merged) and
  (via == "mergePullRequest" implies before.mirrored) and
  ((via != "promote" and via != "mergePullRequest") implies
    (after.main == before.main and after.merged == before.merged))
```

### Nothing reaches production that has not passed checks and been approved by an Owner or Admin

Production moves only to the checked version under an approval an Owner or
Admin gave, or to a version it has already run; and a version joins the ones
production has run only by such a release.

```quint
pure def stepProductionNeedsApproval(before: App, after: App): bool =
  after.production != before.production implies
    (before.shipped.includes(after.production) or
     (after.production == before.checked and before.approval == Given and mayApprove(before.approver)))

pure def stepOnlyAReleaseJoinsTheVersionsRun(before: App, after: App): bool =
  after.shipped != before.shipped implies
    (after.shipped == before.shipped.append(before.checked) and after.production == before.checked and
     before.approval == Given and mayApprove(before.approver))
```

### An open approval is for an offered checked version newer than production, and a given one came from an Owner or Admin

```quint
pure def alwaysApprovalIsSound(a: App): bool =
  (a.approval != NoApproval implies (a.checked > a.production and offered(a))) and
  (a.approval == Given implies mayApprove(a.approver))
```

### Production never runs a version newer than the checked one, nor the checked one a version that was not pushed

```quint
pure def alwaysVersionsAreOrdered(a: App): bool =
  0 <= a.production and a.production <= a.checked and a.checked <= a.pushed
```

### Every version production has run is a real version no newer than the checked one, and the one it runs now is among them

```quint
pure def alwaysShippedPassedChecks(a: App): bool =
  a.shipped.every(v => 0 < v and v <= a.checked) and
  (a.production == 0 or a.shipped.includes(a.production))
```

### Version numbers only grow

The newest pushed and the newest checked version never go back. Only
production does, by a rollback.

```quint
pure def stepVersionsOnlyGrow(before: App, after: App): bool =
  after.pushed >= before.pushed and after.checked >= before.checked
```

### Every production deploy, rollback and secret change is recorded once

Each adds one entry to Team › Activity, saying who, when and from which
channel: a deploy under Deploys with the version, a deploy that failed or
whose merge conflicted under Deploys with the version and why, a rollback
under Deploys with the version it restored, a secret change (set, or removed
from one environment or both) under Secrets with its name and environment,
never its value
([Identity](../identity/index.md#every-membership-change-rename-and-staff-action-is-recorded-once-and-only-an-owner-or-an-admin-reads-the-record)).
The approval that let a deploy or a secret change through is its own entry,
written by Approvals.

```quint
pure def deployOrSecretChange(via: str): bool =
  via == "promote" or failedDeploy(via) or via == "rollBack" or via == "setPreviewSecret" or
  via == "setProductionSecret" or via == "removeSecret"

pure def stepDeploysRollbacksAndSecretsAreRecorded(before: App, via: str, after: App): bool =
  deployOrSecretChange(via) implies after.recorded == before.recorded + 1
```

### Every database restore and every custom domain added or removed is recorded once

Each adds one entry to Team › Activity, saying who, when and from which
channel: a restore when the copy replaces production's database, with the
point it went back to, and a domain when it is added or removed, with its
name. Making
a copy changes nothing in production and is not recorded. The approval that
let a restore through is its own entry, written by Approvals.

```quint
pure def restoreOrDomain(via: str): bool = via == "swapIn" or via == "addDomain" or via == "removeDomain"

pure def stepRestoresAndDomainsAreRecorded(before: App, via: str, after: App): bool =
  restoreOrDomain(via) implies after.recorded == before.recorded + 1
```

### Nothing else in hosting adds an entry to the record, and nothing takes one away

```quint
pure def recordedHere(via: str): bool = deployOrSecretChange(via) or restoreOrDomain(via)

pure def stepOnlyRecordedChangesAddAnEntry(before: App, via: str, after: App): bool =
  not(recordedHere(via)) implies after.recorded == before.recorded
```

### Production can run an approved version while a newer push is still unchecked

```quint
pure def sometimesShipped(a: App): bool =
  a.production > 0 and a.production == a.checked and a.pushed > a.checked

pure val eval_witness_sometimesShipped = (
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer),
  ("approve", Admin), ("promote", Admin), ("push", 1, Developer)
)
```

### Billing pauses the project's builds at a cap or for an empty wallet, and stops production once the wallet has been empty 72 hours, until a top-up

Hosting follows billing: builds pause when the organization's spend or the
project's reaches its cap, the wallet is empty or the plan charge was
declined
([Billing](../billing/index.md#a-projects-builds-and-previews-are-paused-exactly-when-its-own-spend-has-reached-its-own-cap-or-everyones-are)),
and production stops after the wallet has been empty 72 hours
([Billing](../billing/index.md#production-stays-up-until-the-wallet-is-empty-and-for-72-hours-after-then-stops)).
Only a top-up, or paying the plan, restarts it
([Billing](../billing/index.md#only-topping-up-paying-the-plan-or-restoring-a-deleted-project-restarts-production)),
and builds resume only once production is back. Stopped production is
always paused. Stopping closes an open request or approval for production:
a deploy is refused while production is stopped, never queued, and after the
top-up it needs a new request.

```quint
pure def canPauseBuilds(a: App): bool = not(a.paused)
pure def pauseBuilds(a: App): App = { ...a, paused: true }

pure def canResumeBuilds(a: App): bool = a.paused and not(a.stopped)
pure def resumeBuilds(a: App): App = { ...a, paused: false }

pure def canStopProduction(a: App): bool = not(a.stopped)
pure def stopProduction(a: App): App = { ...a, stopped: true, paused: true, approval: NoApproval }

pure def canRestartProduction(a: App): bool = a.stopped
pure def restartProduction(a: App): App = { ...a, stopped: false }

pure def alwaysStoppedProductionIsPausedWithNothingToApprove(a: App): bool =
  a.stopped implies (a.paused and a.approval == NoApproval)
```

### While production is stopped no deploy, rollback or database restore runs, and while builds are paused nothing with a monthly fee starts

Until a top-up brings production back, it stays on the version it runs,
nothing joins the versions it has run, no deploy fails, no request for
production is open, and the database, its restore points and a restored copy
waiting stay as they are. Ship shows
production stopped with a top-up instead of these controls. While the
project's builds are paused, at a cap, for an empty wallet or a declined
plan charge, no monthly fee is accepted and Postgres, a long-running service and a custom domain do not
start; what already runs keeps its fee, which billing charges only while
production is up
([Billing](../billing/index.md#a-fixed-fee-is-charged-only-after-its-price-was-shown-and-accepted)).
Merging, rolling back and restoring spend nothing, so a pause alone stops
none of them.

```quint
pure def stepNothingStartsWhileStoppedOrPaused(before: App, via: str, after: App): bool =
  (before.stopped implies
    (after.production == before.production and after.shipped == before.shipped and
     after.rollbacks == before.rollbacks and after.failedDeploys == before.failedDeploys and
     after.database == before.database and after.points == before.points and after.copy == before.copy and
     after.approval == NoApproval)) and
  (before.paused implies
    (after.fees.subseteq(before.fees) and
     (before.engine == Sqlite implies after.engine == Sqlite) and
     (before.service == NoService implies after.service == NoService) and
     (before.domain == NoDomain implies after.domain == NoDomain)))
```

### Production can be stopped with a version live

```quint
pure def sometimesStoppedWithAVersionLive(a: App): bool = a.stopped and a.production > 0

pure val eval_witness_sometimesStoppedWithAVersionLive = (
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner),
  ("promote", Owner), ("stopProduction", Owner)
)
```

### Production stays up while the project's builds are paused, and can still be rolled back

```quint
pure def sometimesRolledBackWhilePaused(a: App): bool =
  a.paused and not(a.stopped) and a.rollbacks >= 1

pure val eval_witness_sometimesRolledBackWhilePaused = (
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("push", 1, Developer), ("passChecks", Developer), ("pauseBuilds", Owner),
  ("requestApproval", Developer), ("approve", Admin), ("promote", Admin), ("rollBack", 1, Owner)
)
```

## Story: Take it back

> As an owner, I want to put production back on the version before in one
> step, without losing anything my users wrote since, so that a bad release
> costs minutes.

### An Owner or an Admin puts production back on any other version it has run, in one step

However many releases ago, and whether its number is lower or higher: a
rollback can itself be undone. Not while production is stopped for an empty
wallet. The checked version stays as it is.
Restoring the checked version itself closes an approval asked for it,
because nothing is left to approve.

```quint
pure val versionValues = Set(1, 2, 3)

pure def canRollBack(a: App, version: int, by: Role): bool =
  mayApprove(by) and a.shipped.includes(version) and version != a.production and not(a.stopped)
pure def rollBack(a: App, version: int, by: Role): App = {
  ...a, production: version, rollbacks: a.rollbacks + 1, recorded: a.recorded + 1,
  approval: if (version == a.checked) NoApproval else a.approval
}
```

### A rollback can be undone in one step

Two releases and two rollbacks later production is back on the newest
version: the second rollback restored a version newer than the one running.

```quint
pure def sometimesRollbackUndone(a: App): bool =
  a.rollbacks == 2 and a.shipped.length() == 2 and a.production == a.checked

pure val eval_witness_sometimesRollbackUndone = (
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Admin), ("promote", Admin),
  ("rollBack", 1, Owner), ("rollBack", 2, Admin)
)
```

### No version production has run is forgotten

So a version that can be restored today can be restored later: the only one
that cannot be restored is the one running.

```quint
pure def stepShippedIsKept(before: App, after: App): bool =
  before.shipped.every(v => after.shipped.includes(v))
```

### The production database takes migrations and writes once a version is live

Each change first keeps the database as it was as a restore point, taken
that day. Production stopped for an empty wallet takes none.

```quint
pure def canWriteDatabase(a: App): bool = a.production > 0 and not(a.stopped)
pure def writeDatabase(a: App): App =
  { ...a, database: a.database + 1, points: a.points.append({ taken: a.day, changes: a.database }) }
```

### A restore point is taken before every migration

And before every write, so the database can go back to any day of the last
30.

```quint
pure def stepRestorePointBeforeEveryChange(before: App, via: str, after: App): bool =
  via == "writeDatabase" implies after.points == before.points.append({ taken: before.day, changes: before.database })
```

### The production database is restored into a copy, to a point taken in the last 30 days, and replaces production's database only with an Owner's or an Admin's approval

The 30 days are the same for every engine, SQLite or Postgres. A restore is
an Owner's or an Admin's own step, or an agent's request, which reaches every
Owner and Admin as an approval
([Approvals](../approvals/index.md#an-agent-raises-a-question-or-an-approval-vibecloud-only-a-question)).
An Owner or an Admin restores the copy, and an Owner or an Admin swaps it in;
a Developer, a Billing member or a Reviewer can do neither, nor ask for it.
Neither runs while production is stopped for an empty wallet. Nothing else
takes the database back. The swap is recorded
([below](#every-database-restore-and-every-custom-domain-added-or-removed-is-recorded-once)).

```quint
pure val restoreDays = 30
pure val pointValues = Set(0, 1, 2)

pure def canRestoreToCopy(a: App, point: int, by: Role): bool =
  mayApprove(by) and not(a.stopped) and a.points.some(p => p.changes == point and a.day - p.taken <= restoreDays)
pure def restoreToCopy(a: App, point: int, by: Role): App = { ...a, copy: point }

pure def canSwapIn(a: App, by: Role): bool = mayApprove(by) and a.copy >= 0 and not(a.stopped)
pure def swapIn(a: App, by: Role): App = { ...a, database: a.copy, copy: -1, recorded: a.recorded + 1 }

pure def stepOnlyASwapTakesTheDatabaseBack(before: App, via: str, after: App): bool =
  after.database < before.database implies (via == "swapIn" and after.database == before.copy)
```

### Production's database can be restored to a point before later changes

```quint
pure def sometimesDatabaseRestored(a: App): bool = a.points.some(p => p.changes > a.database)

pure val eval_witness_sometimesDatabaseRestored = (
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("writeDatabase", Developer), ("writeDatabase", Developer), ("restoreToCopy", 0, Owner), ("swapIn", Admin)
)
```

### A code rollback never rolls back the database

```quint
pure def stepRollbackKeepsTheDatabase(before: App, after: App): bool =
  (after.production < before.production or after.rollbacks > before.rollbacks) implies
    after.database == before.database
```

### The database is SQLite until an Owner, an Admin or a Developer asks for Postgres, after accepting its monthly fee, and the move keeps every change

Not while the project's builds are paused. Nothing but the request
provisions Postgres, and it is not undone. It
starts at the smallest size, 0.025 vCPU, 0.5 GB memory, 1 GB disk and 1 GB
egress a month, quoted as that size's provider price from the
[PRD's price rows](../product/prd.md#pricing) plus 20%.

```quint
pure def canAskForPostgres(a: App, by: Role): bool =
  mayBuild(by) and a.engine == Sqlite and a.fees.contains(PostgresFee) and not(a.paused)
pure def askForPostgres(a: App, by: Role): App = { ...a, engine: Postgres }

pure def stepPostgresOnlyWhenAsked(before: App, via: str, after: App): bool =
  after.engine != before.engine implies
    (via == "askForPostgres" and after.engine == Postgres and after.database == before.database)

pure def sometimesPostgresWithData(a: App): bool = a.engine == Postgres and a.database >= 1
```

### Data, restore points, a restored copy and rollbacks exist only once a version has shipped

No count of changes is ever negative.

```quint
pure def alwaysShippedBeforeData(a: App): bool =
  a.database >= 0 and a.rollbacks >= 0 and a.copy >= -1 and a.points.every(p => p.changes >= 0) and
  ((a.database > 0 or a.rollbacks > 0 or a.copy >= 0 or a.points.length() > 0) implies a.production > 0)
```

### Production can be rolled back with the data written since kept

```quint
pure def sometimesRolledBack(a: App): bool =
  a.rollbacks >= 1 and a.database >= 1 and a.production < a.checked

pure val eval_witness_sometimesRolledBack = (
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Admin), ("promote", Admin),
  ("writeDatabase", Developer), ("rollBack", 1, Owner)
)
```

### After a rollback production can be more than one release behind the newest

The newest checked version and an older one have both run, and production
is on a version older than both.

```quint
pure def sometimesSkippedBack(a: App): bool =
  a.rollbacks >= 1 and a.shipped.includes(a.checked) and
  a.shipped.some(v => a.production < v and v < a.checked)

pure val eval_witness_sometimesSkippedBack = (
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Admin), ("promote", Admin),
  ("push", 1, Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("rollBack", 1, Owner)
)
```

## Story: Run a long-lived backend

> As a builder, I want a backend that needs a long-running process to run as
> a service whose monthly fee I saw and accepted first, and to sleep when
> nobody uses it, so that I never pay for something I did not agree to.

### A fixed fee is accepted, once its monthly price was shown, by whoever may start what it pays for

Postgres and a long-running service by an Owner, an Admin or a Developer, a
custom domain by an Owner or an Admin. Each is accepted once, and none while
the project's builds are paused. On screen a fixed fee is called a monthly
fee.

```quint
pure def mayStart(fee: FixedFee, by: Role): bool = if (fee == DomainFee) mayApprove(by) else mayBuild(by)

pure def canAcceptFee(a: App, fee: FixedFee, by: Role): bool =
  mayStart(fee, by) and not(a.fees.contains(fee)) and not(a.paused)
pure def acceptFee(a: App, fee: FixedFee, by: Role): App = { ...a, fees: a.fees.union(Set(fee)) }
```

### Nothing with a fixed fee starts before its fee was accepted

Postgres, a custom domain and a long-running service each run only once
their monthly fee was accepted.

```quint
pure def alwaysFixedFeesAcceptedFirst(a: App): bool =
  (a.engine == Postgres implies a.fees.contains(PostgresFee)) and
  (a.domain != NoDomain implies a.fees.contains(DomainFee)) and
  (a.service != NoService implies a.fees.contains(ServiceFee))
```

### A backend that declares a long-running process runs as a service only after its monthly fee was accepted, sleeps when idle and wakes on a request

An Owner, an Admin or a Developer starts it, while the project's builds are
not paused. Its size is what the agent
declared for it, quoted the same way as Postgres: that size's provider price
from the [PRD's price rows](../product/prd.md#pricing) plus 20%.

```quint
pure def canStartService(a: App, by: Role): bool =
  mayBuild(by) and a.service == NoService and a.fees.contains(ServiceFee) and not(a.paused)
pure def startService(a: App, by: Role): App = { ...a, service: Running }

pure def canSleepService(a: App): bool = a.service == Running
pure def sleepService(a: App): App = { ...a, service: Asleep }

pure def canWakeService(a: App): bool = a.service == Asleep
pure def wakeService(a: App): App = { ...a, service: Running }
```

### A service nobody uses sleeps

```quint
pure def sometimesServiceAsleep(a: App): bool = a.service == Asleep
```

## Story: Keep secrets in their environment

> As an owner, I want each secret set by name for the preview or for
> production, never shown again and never handed to the other environment,
> so that a preview cannot read what production runs on.

### An Owner or an Admin sets a secret by name for the preview or for production, and its value is never shown again

The app keeps the name only. The value has a secret type: the check refuses
a spec that puts it anywhere it could be read, and nothing here lets it out.

```quint
type SecretValue = str
type Place = InPreview | InProduction | InBoth

pure def canSetPreviewSecret(a: App, by: Role): bool = mayApprove(by)
pure def setPreviewSecret(a: App, name: str, value: SecretValue, by: Role): App =
  { ...a, previewSecrets: a.previewSecrets.union(Set(name)), recorded: a.recorded + 1 }

pure def canSetProductionSecret(a: App, by: Role): bool = mayApprove(by)
pure def setProductionSecret(a: App, name: str, value: SecretValue, by: Role): App =
  { ...a, productionSecrets: a.productionSecrets.union(Set(name)), recorded: a.recorded + 1 }
```

### An Owner or an Admin removes a secret by name from the preview, from production or from both, as one secret change

The next deploy to that environment runs without it.

```quint
pure def fromPreview(place: Place): bool = place == InPreview or place == InBoth
pure def fromProduction(place: Place): bool = place == InProduction or place == InBoth

pure def canRemoveSecret(a: App, name: str, place: Place, by: Role): bool =
  mayApprove(by) and
  (fromPreview(place) implies a.previewSecrets.contains(name)) and
  (fromProduction(place) implies a.productionSecrets.contains(name))
pure def removeSecret(a: App, name: str, place: Place, by: Role): App = {
  ...a, recorded: a.recorded + 1,
  previewSecrets: if (fromPreview(place)) a.previewSecrets.exclude(Set(name)) else a.previewSecrets,
  productionSecrets: if (fromProduction(place)) a.productionSecrets.exclude(Set(name)) else a.productionSecrets
}

pure def sometimesSecretRemovedFromOneEnvironment(a: App): bool =
  a.productionSecrets.exists(n => not(a.previewSecrets.contains(n))) and a.recorded >= 3

pure val eval_witness_sometimesSecretRemovedFromOneEnvironment = (
  ("setPreviewSecret", "API_URL", "a", Owner), ("setProductionSecret", "API_URL", "b", Admin),
  ("removeSecret", "API_URL", InPreview, Owner)
)
```

### A secret reaches only the environment it was set for

What the preview receives grows only when a secret is set for the preview,
and what production receives only when one is set for production; either
shrinks only when a secret is removed from it. A deploy, a release or a
rollback never carries a secret across.

```quint
pure def stepSecretsStayInTheirEnvironment(before: App, via: str, after: App): bool =
  (via == "setPreviewSecret" or after.previewSecrets.subseteq(before.previewSecrets)) and
  (via == "setProductionSecret" or after.productionSecrets.subseteq(before.productionSecrets)) and
  (via == "removeSecret" or before.previewSecrets.subseteq(after.previewSecrets)) and
  (via == "removeSecret" or before.productionSecrets.subseteq(after.productionSecrets))
```

### One name can be set in both environments while another is production's alone

```quint
pure def sometimesSecretsDiffer(a: App): bool =
  a.previewSecrets.exists(n => a.productionSecrets.contains(n)) and
  a.productionSecrets.exists(n => not(a.previewSecrets.contains(n)))

pure val eval_witness_sometimesSecretsDiffer = (
  ("setPreviewSecret", "API_URL", "a", Owner), ("setProductionSecret", "API_URL", "b", Admin),
  ("setProductionSecret", "LIVE_KEY", "c", Owner)
)
```

## Story: Use my own domain

> As an owner, I want to type my domain, add one DNS record and never think
> about its certificate, so that my app is at my own address without my
> running anything.

On screen the domain sits under Address on the Ship page. Typing a name
offers Add for its monthly fee; accepting the fee adds the domain, and the
fee starts that day. A name that is not a domain name (www.example.com is
one) or that another app already uses is refused with the reason, and
nothing is added or charged. Until its record is seen the domain reads
Waiting for DNS above a card with the one CNAME record to add: its name, and
the value with a copy button. VibeCloud keeps checking for the record on its
own until it is seen; Check now looks at once and, while the record is not
there, shows "Not seen yet · checked <time>". Once the record is seen the
domain reads Live and the card goes away.

### An Owner or an Admin adds a domain by name, after accepting its monthly fee, and it serves once its one DNS record is seen

Not while the project's builds are paused.

```quint
pure def canAddDomain(a: App, hostname: str, by: Role): bool =
  mayApprove(by) and a.domain == NoDomain and hostname != "" and a.fees.contains(DomainFee) and not(a.paused)
pure def addDomain(a: App, hostname: str, by: Role): App =
  { ...a, domain: AwaitingRecord, hostname: hostname, recorded: a.recorded + 1 }

pure def canSeeRecord(a: App): bool = a.domain == AwaitingRecord
pure def seeRecord(a: App): App = { ...a, domain: Serving }

pure def alwaysDomainHasItsName(a: App): bool = (a.domain != NoDomain) iff (a.hostname != "")
```

### An Owner or an Admin removes a custom domain, which stops serving at once and ends its monthly fee

The app stops answering at that name, and billing drops the fee from the
next month
([Billing](../billing/index.md#a-fixed-fee-is-charged-only-after-its-price-was-shown-and-accepted)):
adding a domain again needs its fee accepted again. Nothing else ends a
domain's monthly fee. The removal is recorded
with the domain's name
([above](#every-database-restore-and-every-custom-domain-added-or-removed-is-recorded-once)).

```quint
pure def canRemoveDomain(a: App, by: Role): bool = mayApprove(by) and a.domain != NoDomain
pure def removeDomain(a: App, by: Role): App =
  { ...a, domain: NoDomain, hostname: "", fees: a.fees.exclude(Set(DomainFee)), recorded: a.recorded + 1 }

pure def stepARemovedDomainStopsAndEndsItsFee(before: App, via: str, after: App): bool =
  via == "removeDomain" implies (after.domain == NoDomain and not(after.fees.contains(DomainFee)))

pure def stepOnlyARemovedDomainEndsItsFee(before: App, via: str, after: App): bool =
  (before.fees.contains(DomainFee) and not(after.fees.contains(DomainFee))) implies via == "removeDomain"
```

### A certificate that comes due is renewed without anyone asking

Unless an Owner or an Admin removes its domain first.

```quint
pure def canComeDue(a: App): bool = a.domain == Serving
pure def comeDue(a: App): App = { ...a, domain: RenewalDue }

pure def canRenewCertificate(a: App): bool = a.domain == RenewalDue
pure def renewCertificate(a: App): App = { ...a, domain: Serving }

pure def leadsToCertificateRenewed(a: App, later: App): bool =
  a.domain == RenewalDue implies (later.domain == Serving or later.domain == NoDomain)

pure val fair_renewCertificate = "weak"
```

### A domain serves only after its record was seen, and then keeps serving under the name typed until it is removed

Adding it is the only way it starts to wait, and its record being seen the
only way it starts to serve. Its certificate is then current or due for
renewal, never expired: nothing but its removal by an Owner or an Admin
takes a domain down or changes its name.

```quint
pure def serves(d: Domain): bool = d == Serving or d == RenewalDue

pure def stepDomainServesAfterItsRecord(before: App, via: str, after: App): bool =
  (before.domain == NoDomain implies
    (after.domain == NoDomain or (via == "addDomain" and after.domain == AwaitingRecord))) and
  (before.domain == AwaitingRecord implies
    (after.domain == AwaitingRecord or (via == "seeRecord" and after.domain == Serving) or
     (via == "removeDomain" and after.domain == NoDomain))) and
  (serves(before.domain) implies (serves(after.domain) or (via == "removeDomain" and after.domain == NoDomain))) and
  (after.hostname != before.hostname implies (via == "addDomain" or via == "removeDomain"))

pure def sometimesDomainServesProduction(a: App): bool = a.domain == Serving and a.production > 0
```
