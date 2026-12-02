# Hosting

One app's environments: the preview of its thread, production, and the
production database. Versions are numbered in the order they were pushed,
and 0 means none. Times are whole days.
Why: [PRD, Hosting](../product/prd.md#hosting).

## Story: Preview every change

> As a builder, I want every change I push to appear at a preview address
> once its checks pass, and the preview to go away by itself when I stop, so
> that I can show work without managing an environment.

### An app has a newest pushed version, a newest checked version, a production version and the one before it

It also knows whether a production approval is pending or given and which
role gave it, whether its preview is live, how many days ago the preview was
last deployed, how many changes its production database has taken, and how
often production was rolled back.

```quint
type Role = Owner | Admin | Developer | Billing | Reviewer
type Approval = NoApproval | Pending | Given
type PreviewState = NoPreview | Live | Lapsed
type App = {
  pushed: int, checked: int, production: int, previous: int,
  approval: Approval, approver: Role, preview: PreviewState, stale: int,
  database: int, rollbacks: int
}

pure val initial: App = {
  pushed: 0, checked: 0, production: 0, previous: 0,
  approval: NoApproval, approver: Developer, preview: NoPreview, stale: 0,
  database: 0, rollbacks: 0
}
```

### Every push is a new version, and the newest push is deployed to the preview when its checks pass

It becomes the checked version. An approval asked for an older version is
dropped: a newly checked version needs its own.

```quint
pure def push(a: App): App = { ...a, pushed: a.pushed + 1 }

pure def canPassChecks(a: App): bool = a.checked < a.pushed
pure def passChecks(a: App): App =
  { ...a, checked: a.pushed, approval: NoApproval, preview: Live, stale: 0 }
```

### Days since the last deploy are counted while the preview is live, up to seven

```quint
pure val previewDays = 7
pure val daysValues = Set(1, 3, 7)

pure def atMost(a: int, b: int): int = if (a < b) a else b

pure def canElapse(a: App, days: int): bool = days > 0 and a.preview == Live
pure def elapse(a: App, days: int): App = { ...a, stale: atMost(a.stale + days, previewDays) }

pure def alwaysStaleWithinLimit(a: App): bool = 0 <= a.stale and a.stale <= previewDays
```

### A preview expires seven days after its last deploy, and never sooner

```quint
pure def canExpirePreview(a: App): bool = a.preview == Live and a.stale >= previewDays
pure def expirePreview(a: App): App = { ...a, preview: Lapsed }

pure def stepPreviewExpiresOnlyWhenStale(before: App, after: App): bool =
  (before.preview == Live and after.preview == Lapsed) implies before.stale >= previewDays
```

### Deploying again revives the preview and starts its seven days again

```quint
pure def stepDeployRevives(before: App, after: App): bool =
  after.checked > before.checked implies (after.preview == Live and after.stale == 0)
```

### An app has a preview exactly when one of its versions has passed its checks

```quint
pure def alwaysCheckedHasPreview(a: App): bool = (a.checked > 0) iff (a.preview != NoPreview)
```

### A preview left seven days is expired

The sweeper does not leave it live: the next thing that happens to it is a
new deploy or its end.

```quint
pure def leadsToPreviewExpired(a: App, later: App): bool =
  (a.preview == Live and a.stale >= previewDays) implies (later.preview != Live or later.stale < previewDays)

pure val fair_expirePreview = "weak"
```

### A preview nobody deploys to expires

```quint
pure def sometimesPreviewLapsed(a: App): bool = a.preview == Lapsed and a.stale >= previewDays
```

## Story: Ship to production safely

> As an owner, I want production to take only a version whose checks passed
> and that an Owner or Admin approved, so that nothing reaches my users by
> accident.

### An Owner, an Admin or a Developer asks for the checked version to go to production

Only when it is newer than production and no approval is already open.

```quint
pure def mayRequest(who: Role): bool = who == Owner or who == Admin or who == Developer
pure def mayApprove(who: Role): bool = who == Owner or who == Admin

pure def canRequestApproval(a: App, by: Role): bool =
  mayRequest(by) and a.approval == NoApproval and a.checked > a.production
pure def requestApproval(a: App, by: Role): App = { ...a, approval: Pending }
```

### Only an Owner or an Admin approves a pending request

```quint
pure def canApprove(a: App, by: Role): bool = mayApprove(by) and a.approval == Pending
pure def approve(a: App, by: Role): App = { ...a, approval: Given, approver: by }
```

### Production takes the checked version once its approval is given

The version it replaces is kept as the one before, and the approval is used
up.

```quint
pure def canPromote(a: App): bool = a.approval == Given
pure def promote(a: App): App =
  { ...a, production: a.checked, previous: a.production, approval: NoApproval }
```

### Nothing newer reaches production without passed checks and an approval from an Owner or Admin

```quint
pure def stepProductionNeedsApproval(before: App, after: App): bool =
  after.production > before.production implies
    (after.production == before.checked and before.approval == Given and mayApprove(before.approver))
```

### An open approval is for a checked version newer than production, and a given one came from an Owner or Admin

```quint
pure def alwaysApprovalIsSound(a: App): bool =
  (a.approval != NoApproval implies a.checked > a.production) and
  (a.approval == Given implies mayApprove(a.approver))
```

### Production never runs a version newer than the checked one, and the version before it is older

```quint
pure def alwaysVersionsAreOrdered(a: App): bool =
  0 <= a.previous and a.previous <= a.production and a.production <= a.checked and a.checked <= a.pushed and
  (a.production > 0 implies a.previous < a.production)
```

### Version numbers only grow

```quint
pure def stepVersionsOnlyGrow(before: App, after: App): bool =
  after.pushed >= before.pushed and after.checked >= before.checked
```

### Production can run an approved version while a newer push is still unchecked

```quint
pure def sometimesShipped(a: App): bool =
  a.production > 0 and a.production == a.checked and a.pushed > a.checked

pure val eval_witness_sometimesShipped = (
  ("push", Developer), ("passChecks", Developer), ("requestApproval", Developer),
  ("approve", Admin), ("promote", Admin), ("push", Developer)
)
```

## Story: Take it back

> As an owner, I want to put production back on the version before in one
> step, without losing anything my users wrote since, so that a bad release
> costs minutes.

### The production version before is restored in one step

The version rolled back from stays the checked version, and needs a new
approval to return.

```quint
pure def canRollBack(a: App): bool = a.previous > 0
pure def rollBack(a: App): App =
  { ...a, production: a.previous, previous: 0, rollbacks: a.rollbacks + 1 }

pure val eval_witness_canRollBack = (
  ("push", Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("push", Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Admin), ("promote", Admin),
  ("rollBack", Owner)
)
```

### Production goes back only to the version before it

```quint
pure def stepBackOnlyToPrevious(before: App, after: App): bool =
  after.production < before.production implies (before.previous > 0 and after.production == before.previous)
```

### The production database takes migrations and writes once a version is live

```quint
pure def canWriteDatabase(a: App): bool = a.production > 0
pure def writeDatabase(a: App): App = { ...a, database: a.database + 1 }
```

### A code rollback never rolls back the database

```quint
pure def stepRollbackKeepsTheDatabase(before: App, after: App): bool =
  (after.production < before.production or after.rollbacks > before.rollbacks) implies
    after.database == before.database

pure def stepDatabaseNeverGoesBack(before: App, after: App): bool = after.database >= before.database
```

### Data and rollbacks exist only once a version has shipped

```quint
pure def alwaysShippedBeforeData(a: App): bool =
  a.database >= 0 and a.rollbacks >= 0 and ((a.database > 0 or a.rollbacks > 0) implies a.production > 0)
```

### Production can be rolled back with the data written since kept

```quint
pure def sometimesRolledBack(a: App): bool =
  a.rollbacks >= 1 and a.database >= 1 and a.production < a.checked

pure val eval_witness_sometimesRolledBack = (
  ("push", Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("push", Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Admin), ("promote", Admin),
  ("writeDatabase", Developer), ("rollBack", Owner)
)
```
