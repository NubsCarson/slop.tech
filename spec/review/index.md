# Prototype and client review

One prototype under review: its versions, the share link a client opens, the
comments reviewers leave and the verdicts they give. Reviewers are told
apart by a number; comments and replies are counted, not listed, and the
spot a comment is pinned to is left to the page.
Why: [PRD, Prototype and client review](../product/prd.md#prototype-and-client-review).

## Story: Share a prototype with a client

> As a builder, I want to send a client one link to the newest version of my
> prototype, with no account to create, so that their feedback starts the
> moment they open it.

### A prototype has a newest version, a share link, named reviewers, comments and verdicts

A comment is open, sent to an agent or resolved. A verdict is approved or
changes wanted, and counts for the newest version, which is the one the link
opens. The prototype remembers which reviewers gave a name, which of them
commented and which gave each verdict. The builder, agents and reviewers act
on it, and a new version can leave a notice for reviewers.

```quint
type Actor = Builder | Agent | Reviewer
type Expiry = NoExpiry | ExpiresLater | Expired
type Review = { version: int, linkOn: bool, expiry: Expiry, reviewers: Set[int], commenters: Set[int], openComments: int, sentComments: int, resolvedComments: int, replies: int, approvedBy: Set[int], changesBy: Set[int] }
type Notice = TellReviewers({ resolved: int, version: int })
type Outcome = { state: Review, out: List[Notice] }

pure val initial: Review = { version: 1, linkOn: false, expiry: NoExpiry, reviewers: Set(), commenters: Set(), openComments: 0, sentComments: 0, resolvedComments: 0, replies: 0, approvedBy: Set(), changesBy: Set() }

pure val whoValues = Set(1, 2)
pure val onVersionValues = Set(1, 2, 3)
```

### An agent publishes a new version, which resolves the comments whose threads merged into it and starts with no verdicts

A version that resolves comments leaves one notice saying how many and in
which version; a version that resolves none leaves no notice.

```quint
pure def canPublish(r: Review, merged: int, by: Actor): bool =
  by == Agent and 0 <= merged and merged <= r.sentComments
pure def publish(r: Review, merged: int, by: Actor): Outcome = {
  state: { ...r, version: r.version + 1, sentComments: r.sentComments - merged, resolvedComments: r.resolvedComments + merged, approvedBy: Set(), changesBy: Set() },
  out: if (merged > 0) List(TellReviewers({ resolved: merged, version: r.version + 1 })) else List()
}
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

Setting an expiry again replaces the old one, and renews a link that has
expired. Clearing it means the link no longer expires.

```quint
pure def canSetExpiry(r: Review, by: Actor): bool = by == Builder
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
opens. From then on the prototype knows that reviewer by their number.
Giving a name a second time changes nothing.

```quint
pure def canJoinReview(r: Review, who: int, withName: bool, by: Actor): bool =
  by == Reviewer and linkOpens(r) and withName
pure def joinReview(r: Review, who: int, withName: bool, by: Actor): Review =
  { ...r, reviewers: r.reviewers.union(Set(who)) }
```

### The first version is number one, and nothing is counted below zero

```quint
pure def alwaysCountsMakeSense(r: Review): bool =
  r.version >= 1 and r.openComments >= 0 and r.sentComments >= 0 and
  r.resolvedComments >= 0 and r.replies >= 0
```

### A client can be in through the link, and a link a client used can expire

```quint
pure def sometimesClientIsIn(r: Review): bool = linkOpens(r) and r.reviewers.size() > 0
pure def sometimesLinkExpired(r: Review): bool =
  r.linkOn and r.expiry == Expired and r.reviewers.size() > 0
```

## Story: Comment and approve as a client

> As a client, I want to pin comments on the prototype and say whether a
> version is approved, so that the builder knows exactly what to change and
> when I am happy.

### Only a reviewer who gave a name comments, through a link that opens

It is the reviewer commenting who must have given a name, not just some
reviewer. Everyone who ever commented is among the named reviewers, and
where there is a comment, one of them made it.

```quint
pure def canComment(r: Review, who: int, by: Actor): bool =
  by == Reviewer and linkOpens(r) and r.reviewers.contains(who)
pure def comment(r: Review, who: int, by: Actor): Review =
  { ...r, openComments: r.openComments + 1, commenters: r.commenters.union(Set(who)) }

pure def commentsMade(r: Review): int = r.openComments + r.sentComments + r.resolvedComments

pure def alwaysCommentsComeFromReviewers(r: Review): bool =
  r.commenters.subseteq(r.reviewers) and
  (commentsMade(r) > 0 implies r.commenters.exists(w => r.reviewers.contains(w)))
```

### A named reviewer replies to a comment, through a link that opens

```quint
pure def canReply(r: Review, who: int, by: Actor): bool =
  by == Reviewer and linkOpens(r) and r.reviewers.contains(who) and commentsMade(r) > 0
pure def reply(r: Review, who: int, by: Actor): Review = { ...r, replies: r.replies + 1 }

pure def alwaysRepliesAnswerComments(r: Review): bool = r.replies > 0 implies commentsMade(r) > 0
```

### The builder sends an open comment to an agent as a thread

```quint
pure def canSendToAgent(r: Review, by: Actor): bool = by == Builder and r.openComments > 0
pure def sendToAgent(r: Review, by: Actor): Review =
  { ...r, openComments: r.openComments - 1, sentComments: r.sentComments + 1 }
```

### Each named reviewer gives at most one verdict on the newest version: approved, or changes wanted

A verdict names the version it is for, and is refused once a newer one is
out: a reviewer still looking at the old version cannot approve the new one
unseen. Nobody is counted under both verdicts, and everyone counted gave a
name.

```quint
pure def gaveVerdict(r: Review, who: int): bool = r.approvedBy.contains(who) or r.changesBy.contains(who)

pure def canApprove(r: Review, who: int, onVersion: int, by: Actor): bool =
  by == Reviewer and linkOpens(r) and r.reviewers.contains(who) and onVersion == r.version and
  not(gaveVerdict(r, who))
pure def approve(r: Review, who: int, onVersion: int, by: Actor): Review =
  { ...r, approvedBy: r.approvedBy.union(Set(who)) }

pure def canWantChanges(r: Review, who: int, onVersion: int, by: Actor): bool =
  by == Reviewer and linkOpens(r) and r.reviewers.contains(who) and onVersion == r.version and
  not(gaveVerdict(r, who))
pure def wantChanges(r: Review, who: int, onVersion: int, by: Actor): Review =
  { ...r, changesBy: r.changesBy.union(Set(who)) }

pure def alwaysOneVerdictEach(r: Review): bool =
  r.approvedBy.subseteq(r.reviewers) and r.changesBy.subseteq(r.reviewers) and
  r.approvedBy.forall(w => not(r.changesBy.contains(w)))
```

### Nobody gets in, comments, replies or gives a verdict through a link that is off or expired

```quint
pure def stepClosedLinkLetsNothingIn(before: Review, after: Review): bool =
  not(linkOpens(before)) implies
    (after.reviewers.subseteq(before.reviewers) and commentsMade(after) == commentsMade(before) and
     after.replies == before.replies and
     after.approvedBy.subseteq(before.approvedBy) and after.changesBy.subseteq(before.changesBy))
```

### Verdicts belong to a version: a new version starts with none, and nothing else takes a verdict back

```quint
pure def stepNewVersionHasNoVerdicts(before: Review, after: Review): bool =
  after.version > before.version implies (after.approvedBy.size() == 0 and after.changesBy.size() == 0)

pure def stepVerdictsStandUntilNewVersion(before: Review, after: Review): bool =
  (not(before.approvedBy.subseteq(after.approvedBy)) or not(before.changesBy.subseteq(after.changesBy))) implies
    after.version > before.version
```

### A comment is resolved only by a new version, after it was sent to an agent, and no comment is ever lost

There is no other way to resolve one: a comment that needs no change still
waits for the builder to send it and for a version that counts it as merged.
Comments are counted for the prototype, not for each version, so one left on
an older version is still unresolved on the newest.

```quint
pure def stepResolvedByNewVersion(before: Review, after: Review): bool =
  after.resolvedComments > before.resolvedComments implies
    (after.version > before.version and after.resolvedComments - before.resolvedComments <= before.sentComments)

pure def stepCommentsAreKept(before: Review, after: Review): bool =
  commentsMade(after) >= commentsMade(before) and after.resolvedComments >= before.resolvedComments
```

### When a new version resolves comments, their reviewers are told, and nobody is told otherwise

The notice says how many comments the version resolved and which version it
is; each goes to the reviewer who wrote the comment.

```quint
pure def stepReviewersAreTold(before: Review, after: Review, out: List[Notice]): bool =
  val resolved = after.resolvedComments - before.resolvedComments
  if (resolved > 0) out == List(TellReviewers({ resolved: resolved, version: after.version }))
  else out.length() == 0
```

### A version is approved when a verdict was given, none wants changes and no comment is unresolved

A comment sent to an agent stays unresolved until a version with its change
is published, and that version waits for verdicts of its own.

```quint
pure def approved(r: Review): bool =
  r.approvedBy.size() > 0 and r.changesBy.size() == 0 and r.openComments == 0 and r.sentComments == 0

pure def stepNewVersionIsNotYetApproved(before: Review, after: Review): bool =
  after.version > before.version implies not(approved(after))
```

### A client can ask for changes, and can approve the version that answers their comment

```quint
pure def sometimesChangesWanted(r: Review): bool = r.changesBy.size() > 0 and r.openComments > 0

pure def sometimesApprovedAfterChanges(r: Review): bool =
  approved(r) and r.version >= 2 and r.resolvedComments > 0

pure val eval_witness_sometimesApprovedAfterChanges =
  (("share", Builder), ("joinReview", 1, true, Reviewer), ("comment", 1, Reviewer), ("sendToAgent", Builder), ("publish", 1, Agent), ("approve", 1, 2, Reviewer))
```
