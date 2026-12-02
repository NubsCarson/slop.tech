# Hosting

One app's environments: the preview of its thread, production and its
database, the secrets each environment receives, and a custom domain.
Versions are numbered in the order they were pushed, and 0 means none. Times
are whole days.
Why: [PRD, Hosting](../product/prd.md#hosting).

## Story: Preview every change

> As a builder, I want every change I push to appear at a preview address
> once its checks pass, and the preview to go away by itself when I stop, so
> that I can show work without managing an environment.

### An app has a newest pushed version, a newest checked version, a production version and every version production has run

It also knows whether a production approval is pending or given, which role
gave it and how many requests were refused; whether its preview is live and
how many days ago it was last deployed; which database it has and how many
changes that has taken; how often production was rolled back and who did it
last; the names of the secrets each environment receives; and its custom
domain's name and where it stands. A new app's database is SQLite.

```quint
type Role = Owner | Admin | Developer | Billing | Reviewer
type Approval = NoApproval | Pending | Given
type PreviewState = NoPreview | Live | Lapsed
type Engine = Sqlite | Postgres
type Domain = NoDomain | AwaitingRecord | Serving | RenewalDue
type App = {
  pushed: int, checked: int, production: int, shipped: List[int],
  approval: Approval, approver: Role, refusals: int, preview: PreviewState, stale: int,
  engine: Engine, database: int, rollbacks: int, rolledBackBy: Role,
  previewSecrets: Set[str], productionSecrets: Set[str], domain: Domain, hostname: str
}

pure val initial: App = {
  pushed: 0, checked: 0, production: 0, shipped: List(),
  approval: NoApproval, approver: Developer, refusals: 0, preview: NoPreview, stale: 0,
  engine: Sqlite, database: 0, rollbacks: 0, rolledBackBy: Developer,
  previewSecrets: Set(), productionSecrets: Set(), domain: NoDomain, hostname: ""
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

Days pass while a preview is live or an approval is open, and a day ends an
open approval: see "An approval lasts one day".

```quint
pure val previewDays = 7
pure val daysValues = Set(1, 3, 7)

pure def atMost(a: int, b: int): int = if (a < b) a else b

pure def canElapse(a: App, days: int): bool = days > 0 and (a.preview == Live or a.approval != NoApproval)
pure def elapse(a: App, days: int): App = {
  ...a, approval: NoApproval,
  stale: if (a.preview == Live) atMost(a.stale + days, previewDays) else a.stale
}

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

Its preview is live, or was deleted when it expired; the next deploy creates
it again at the same address.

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

### An Owner or an Admin can refuse a pending request, which can then be asked again

```quint
pure def canRefuseApproval(a: App, by: Role): bool = mayApprove(by) and a.approval == Pending
pure def refuseApproval(a: App, by: Role): App = { ...a, approval: NoApproval, refusals: a.refusals + 1 }

pure def sometimesAskedAgain(a: App): bool = a.approval == Pending and a.refusals >= 1

pure val eval_witness_sometimesAskedAgain = (("push", Developer), ("passChecks", Developer),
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

The version joins the ones production has run, and the approval is used up.

```quint
pure def canPromote(a: App): bool = a.approval == Given
pure def promote(a: App): App =
  { ...a, production: a.checked, shipped: a.shipped.append(a.checked), approval: NoApproval }

pure val weight_requestApproval = 4
pure val weight_approve = 4
pure val weight_promote = 4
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

### An open approval is for a checked version newer than production, and a given one came from an Owner or Admin

```quint
pure def alwaysApprovalIsSound(a: App): bool =
  (a.approval != NoApproval implies a.checked > a.production) and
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

### Any earlier production version is restored in one step

An Owner or an Admin restores any version production has run other than the
one it runs now, however many releases ago, and whether its number is lower
or higher: a rollback can itself be undone. The checked version stays as it
is. Restoring the checked version itself closes an approval asked for it,
because nothing is left to approve.

```quint
pure val versionValues = Set(1, 2, 3)

pure def canRollBack(a: App, version: int, by: Role): bool =
  mayApprove(by) and a.shipped.includes(version) and version != a.production
pure def rollBack(a: App, version: int, by: Role): App = {
  ...a, production: version, rollbacks: a.rollbacks + 1, rolledBackBy: by,
  approval: if (version == a.checked) NoApproval else a.approval
}
```

### A rollback puts production on another version it has run, and only an Owner or Admin makes one

```quint
pure def stepRollbackGoesToAnotherVersionRun(before: App, after: App): bool =
  after.rollbacks > before.rollbacks implies
    (before.shipped.includes(after.production) and after.production != before.production)

pure def alwaysRollbackByOwnerOrAdmin(a: App): bool = a.rollbacks > 0 implies mayApprove(a.rolledBackBy)
```

### A rollback can be undone in one step

Two releases and two rollbacks later production is back on the newest
version: the second rollback restored a version newer than the one running.

```quint
pure def sometimesRollbackUndone(a: App): bool =
  a.rollbacks == 2 and a.shipped.length() == 2 and a.production == a.checked

pure val eval_witness_sometimesRollbackUndone = (
  ("push", Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("push", Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Admin), ("promote", Admin),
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

### The database is SQLite until Postgres is asked for, and the move keeps every change

Nothing but the request provisions Postgres, and it is not undone.

```quint
pure def canAskForPostgres(a: App): bool = a.engine == Sqlite
pure def askForPostgres(a: App): App = { ...a, engine: Postgres }

pure def stepPostgresOnlyWhenAsked(before: App, via: str, after: App): bool =
  after.engine != before.engine implies
    (via == "askForPostgres" and after.engine == Postgres and after.database == before.database)

pure def sometimesPostgresWithData(a: App): bool = a.engine == Postgres and a.database >= 1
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
  ("push", Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("push", Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Admin), ("promote", Admin),
  ("push", Developer), ("passChecks", Developer), ("requestApproval", Developer), ("approve", Owner), ("promote", Owner),
  ("rollBack", 1, Owner)
)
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

pure def canSetPreviewSecret(a: App, by: Role): bool = mayApprove(by)
pure def setPreviewSecret(a: App, name: str, value: SecretValue, by: Role): App =
  { ...a, previewSecrets: a.previewSecrets.union(Set(name)) }

pure def canSetProductionSecret(a: App, by: Role): bool = mayApprove(by)
pure def setProductionSecret(a: App, name: str, value: SecretValue, by: Role): App =
  { ...a, productionSecrets: a.productionSecrets.union(Set(name)) }
```

### A secret reaches only the environment it was set for

What the preview receives changes only when a secret is set for the preview,
and what production receives only when one is set for production. A deploy,
a release or a rollback never carries a secret across.

```quint
pure def sameNames(x: Set[str], y: Set[str]): bool = x.subseteq(y) and y.subseteq(x)

pure def stepSecretsStayInTheirEnvironment(before: App, via: str, after: App): bool =
  (via == "setPreviewSecret" or sameNames(before.previewSecrets, after.previewSecrets)) and
  (via == "setProductionSecret" or sameNames(before.productionSecrets, after.productionSecrets))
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

### An Owner or an Admin adds a domain by name, and it serves once its one DNS record is seen

```quint
pure def canAddDomain(a: App, hostname: str, by: Role): bool =
  mayApprove(by) and a.domain == NoDomain and hostname != ""
pure def addDomain(a: App, hostname: str, by: Role): App = { ...a, domain: AwaitingRecord, hostname: hostname }

pure def canSeeRecord(a: App): bool = a.domain == AwaitingRecord
pure def seeRecord(a: App): App = { ...a, domain: Serving }

pure def alwaysDomainHasItsName(a: App): bool = (a.domain != NoDomain) iff (a.hostname != "")
```

### A certificate that comes due is renewed without anyone asking

```quint
pure def canComeDue(a: App): bool = a.domain == Serving
pure def comeDue(a: App): App = { ...a, domain: RenewalDue }

pure def canRenewCertificate(a: App): bool = a.domain == RenewalDue
pure def renewCertificate(a: App): App = { ...a, domain: Serving }

pure def leadsToCertificateRenewed(a: App, later: App): bool =
  a.domain == RenewalDue implies later.domain == Serving

pure val fair_renewCertificate = "weak"
```

### A domain serves only after its record was seen, and then keeps serving under the name typed

Adding it is the only way it starts to wait, and its record being seen the
only way it starts to serve. Its certificate is then current or due for
renewal, never expired: nothing takes a serving domain down or renames it.

```quint
pure def serves(d: Domain): bool = d == Serving or d == RenewalDue

pure def stepDomainServesAfterItsRecord(before: App, via: str, after: App): bool =
  (before.domain == NoDomain implies
    (after.domain == NoDomain or (via == "addDomain" and after.domain == AwaitingRecord))) and
  (before.domain == AwaitingRecord implies
    (after.domain == AwaitingRecord or (via == "seeRecord" and after.domain == Serving))) and
  (serves(before.domain) implies serves(after.domain)) and
  (after.hostname != before.hostname implies via == "addDomain")

pure def sometimesDomainServesProduction(a: App): bool = a.domain == Serving and a.production > 0
```
