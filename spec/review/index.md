# Prototype and client review

One prototype under review: its versions, the share link a client opens, the
comments reviewers leave and the verdicts they give. Comments and verdicts
are counted, not listed.
Why: [PRD, Prototype and client review](../product/prd.md#prototype-and-client-review).

## Story: Share a prototype with a client

> As a builder, I want to send a client one link to the newest version of my
> prototype, with no account to create, so that their feedback starts the
> moment they open it.

### A prototype has a newest version, a share link, named reviewers, comments and verdicts

A comment is open, sent to an agent or resolved. A verdict is approved or
changes wanted, and counts for the newest version, which is the one the link
opens. The builder, agents and reviewers act on it.

```quint
type Actor = Builder | Agent | Reviewer
type Expiry = NoExpiry | ExpiresLater | Expired
type Review = { version: int, linkOn: bool, expiry: Expiry, reviewers: int, openComments: int, sentComments: int, resolvedComments: int, approvals: int, changesWanted: int }

pure val initial: Review = { version: 1, linkOn: false, expiry: NoExpiry, reviewers: 0, openComments: 0, sentComments: 0, resolvedComments: 0, approvals: 0, changesWanted: 0 }
```

### An agent publishes a new version, which resolves the comments whose threads merged into it and starts with no verdicts

```quint
pure def canPublish(r: Review, merged: int, by: Actor): bool =
  by == Agent and 0 <= merged and merged <= r.sentComments
pure def publish(r: Review, merged: int, by: Actor): Review =
  { ...r, version: r.version + 1, sentComments: r.sentComments - merged, resolvedComments: r.resolvedComments + merged, approvals: 0, changesWanted: 0 }
```

### No version is overwritten: the version number goes up one at a time and never back

```quint
pure def stepVersionsAreKept(before: Review, after: Review): bool =
  after.version == before.version or after.version == before.version + 1
```

### The builder turns the share link on and off

```quint
pure def canShare(r: Review, by: Actor): bool = by == Builder and not(r.linkOn)
pure def share(r: Review, by: Actor): Review = { ...r, linkOn: true }

pure def canStopSharing(r: Review, by: Actor): bool = by == Builder and r.linkOn
pure def stopSharing(r: Review, by: Actor): Review = { ...r, linkOn: false }
```

### The link has no expiry unless the builder sets one, and opens only while it is on and has not expired

Setting an expiry again renews a link that has expired. Clearing it means
the link no longer expires.

```quint
pure def canSetExpiry(r: Review, by: Actor): bool = by == Builder and r.expiry != ExpiresLater
pure def setExpiry(r: Review, by: Actor): Review = { ...r, expiry: ExpiresLater }

pure def canClearExpiry(r: Review, by: Actor): bool = by == Builder and r.expiry != NoExpiry
pure def clearExpiry(r: Review, by: Actor): Review = { ...r, expiry: NoExpiry }

pure def canExpire(r: Review): bool = r.expiry == ExpiresLater
pure def expire(r: Review): Review = { ...r, expiry: Expired }

pure def linkOpens(r: Review): bool = r.linkOn and r.expiry != Expired

pure def stepNoExpiryNeverExpires(before: Review, after: Review): bool =
  before.expiry == NoExpiry implies after.expiry != Expired
```

### A reviewer gets in by giving a name, with no account

The name is all that is asked, and it is asked only through a link that
opens.

```quint
pure def canJoinReview(r: Review, withName: bool, by: Actor): bool =
  by == Reviewer and linkOpens(r) and withName
pure def joinReview(r: Review, withName: bool, by: Actor): Review = { ...r, reviewers: r.reviewers + 1 }
```

### The first version is number one, and nothing is counted below zero

```quint
pure def alwaysCountsMakeSense(r: Review): bool =
  r.version >= 1 and r.reviewers >= 0 and r.openComments >= 0 and r.sentComments >= 0 and
  r.resolvedComments >= 0 and r.approvals >= 0 and r.changesWanted >= 0
```

### A client can be in through the link, and a link a client used can expire

```quint
pure def sometimesClientIsIn(r: Review): bool = linkOpens(r) and r.reviewers > 0
pure def sometimesLinkExpired(r: Review): bool = r.linkOn and r.expiry == Expired and r.reviewers > 0
```

## Story: Comment and approve as a client

> As a client, I want to pin comments on the prototype and say whether a
> version is approved, so that the builder knows exactly what to change and
> when I am happy.

### Only a reviewer who gave a name comments, through a link that opens

```quint
pure def canComment(r: Review, by: Actor): bool = by == Reviewer and linkOpens(r) and r.reviewers > 0
pure def comment(r: Review, by: Actor): Review = { ...r, openComments: r.openComments + 1 }

pure def commentsMade(r: Review): int = r.openComments + r.sentComments + r.resolvedComments

pure def alwaysCommentsComeFromReviewers(r: Review): bool = commentsMade(r) > 0 implies r.reviewers > 0
```

### The builder sends an open comment to an agent as a thread

```quint
pure def canSendToAgent(r: Review, by: Actor): bool = by == Builder and r.openComments > 0
pure def sendToAgent(r: Review, by: Actor): Review =
  { ...r, openComments: r.openComments - 1, sentComments: r.sentComments + 1 }
```

### Each named reviewer gives at most one verdict on the newest version: approved, or changes wanted

```quint
pure def canApprove(r: Review, by: Actor): bool =
  by == Reviewer and linkOpens(r) and r.approvals + r.changesWanted < r.reviewers
pure def approve(r: Review, by: Actor): Review = { ...r, approvals: r.approvals + 1 }

pure def canWantChanges(r: Review, by: Actor): bool =
  by == Reviewer and linkOpens(r) and r.approvals + r.changesWanted < r.reviewers
pure def wantChanges(r: Review, by: Actor): Review = { ...r, changesWanted: r.changesWanted + 1 }

pure def alwaysOneVerdictEach(r: Review): bool = r.approvals + r.changesWanted <= r.reviewers
```

### Nobody gets in, comments or gives a verdict through a link that is off or expired

```quint
pure def stepClosedLinkLetsNothingIn(before: Review, after: Review): bool =
  not(linkOpens(before)) implies
    (after.reviewers == before.reviewers and commentsMade(after) == commentsMade(before) and
     after.approvals <= before.approvals and after.changesWanted <= before.changesWanted)
```

### Verdicts belong to a version: a new version starts with none, and nothing else takes a verdict back

```quint
pure def stepNewVersionHasNoVerdicts(before: Review, after: Review): bool =
  after.version > before.version implies (after.approvals == 0 and after.changesWanted == 0)

pure def stepVerdictsStandUntilNewVersion(before: Review, after: Review): bool =
  (after.approvals < before.approvals or after.changesWanted < before.changesWanted) implies
    after.version > before.version
```

### A comment is resolved only by a new version, after it was sent to an agent, and no comment is ever lost

```quint
pure def stepResolvedByNewVersion(before: Review, after: Review): bool =
  after.resolvedComments > before.resolvedComments implies
    (after.version > before.version and after.resolvedComments - before.resolvedComments <= before.sentComments)

pure def stepCommentsAreKept(before: Review, after: Review): bool =
  commentsMade(after) >= commentsMade(before) and after.resolvedComments >= before.resolvedComments
```

### A version is approved when a verdict was given, none wants changes and no comment is unresolved

A comment sent to an agent stays unresolved until a version with its change
is published, and that version waits for verdicts of its own.

```quint
pure def approved(r: Review): bool =
  r.approvals > 0 and r.changesWanted == 0 and r.openComments == 0 and r.sentComments == 0

pure def stepNewVersionIsNotYetApproved(before: Review, after: Review): bool =
  after.version > before.version implies not(approved(after))
```

### A client can ask for changes, and can approve the version that answers their comment

```quint
pure def sometimesChangesWanted(r: Review): bool = r.changesWanted > 0 and r.openComments > 0

pure def sometimesApprovedAfterChanges(r: Review): bool =
  approved(r) and r.version >= 2 and r.resolvedComments > 0

pure val eval_witness_sometimesApprovedAfterChanges =
  (("share", Builder), ("joinReview", true, Reviewer), ("comment", Reviewer), ("sendToAgent", Builder), ("publish", 1, Agent), ("approve", Reviewer))
```
