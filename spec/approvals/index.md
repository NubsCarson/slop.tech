# Messaging and approvals

One request that waits on a person: a question an agent asks, or an approval
for one change. It reaches the person on the channels they paired, keeps to
their quiet hours, and, when the change is risky, is given only with a
passkey. What is urgent and what needs approval are the owner's settings.
Times are whole hours. Why: [PRD, Messaging and approvals](../product/prd.md#messaging-and-approvals).

## Story: Answer from anywhere

> As a builder, I want my agents' questions to reach me by push, Telegram or
> email, and to answer with a reply, so that work does not wait until I am
> back at my desk.

### A request is a question or an approval, and waits until it is settled

It also knows the change an approval is for and its spend in cents, the
channel it was settled on, the channels paired and those it was sent to,
whether a passkey was presented, the hours waited, whether quiet hours are
on, whether its action was done, and the owner's settings: the kinds marked
urgent, the changes that need approval and the spend limit.

```quint
type Actor = Owner | Agent
type Kind = Question | Approval
type Status = Unasked | Pending | Answered | Approved | Refused | Expired
type Channel = NoChannel | Push | Telegram | Email | Session
type Change = ProductionDeploy | StoreSubmission | Deletion | EditSecrets | Routine
type Ask = {
  kind: Kind, change: Change, cents: int, status: Status, answeredOn: Channel, paired: Set[Channel],
  delivered: Set[Channel], passkey: bool, waited: int, quiet: bool, spent: bool,
  urgentKinds: Set[Kind], needing: Set[Change], limit: int
}

pure val spendLimit = 500

pure val initial: Ask = {
  kind: Question, change: Routine, cents: 0, status: Unasked, answeredOn: NoChannel, paired: Set(),
  delivered: Set(), passkey: false, waited: 0, quiet: false, spent: false,
  urgentKinds: Set(), needing: Set(ProductionDeploy, StoreSubmission, Deletion, EditSecrets), limit: spendLimit
}
```

### A channel is paired once, by the owner, from a signed-in session

Push, Telegram and email are each paired on their own, so a request can
reach two of them. A request already pending is sent to the new channel,
unless quiet hours hold it back.

```quint
pure def remote(channel: Channel): bool = channel == Push or channel == Telegram or channel == Email
pure def maySend(a: Ask): bool = not(a.quiet) or a.urgentKinds.contains(a.kind)
pure def sent(a: Ask): Set[Channel] = if (a.status == Pending and maySend(a)) a.paired else a.delivered

pure def canPairChannel(a: Ask, by: Actor, origin: Channel, channel: Channel): bool =
  by == Owner and origin == Session and remote(channel) and not(a.paired.contains(channel))
pure def pairChannel(a: Ask, by: Actor, origin: Channel, channel: Channel): Ask =
  val joined = { ...a, paired: a.paired.union(Set(channel)) }
  { ...joined, delivered: sent(joined) }

pure def sometimesSentToTwoChannels(a: Ask): bool = a.delivered.contains(Push) and a.delivered.contains(Email)
pure val eval_witness_sometimesSentToTwoChannels = (
  ("pairChannel", Owner, Session, Push), ("raiseQuestion", Agent), ("pairChannel", Owner, Session, Email))
```

### An agent raises one question or one approval, and only an approval can be risky

An approval names its change and what that spends; a question names neither.
Whether it is risky follows from those two, never from what the agent says:
a change other than routine work, or a spend above $5.

```quint
pure val centsValues = Set(-1, 0, 499, 500, 501, 10000)
pure def risky(change: Change, cents: int): bool = change != Routine or cents > spendLimit
pure def isRisky(a: Ask): bool = risky(a.change, a.cents)

pure def canRaiseQuestion(a: Ask, by: Actor): bool = by == Agent and a.status == Unasked
pure def raiseQuestion(a: Ask, by: Actor): Ask =
  val asked = { ...a, kind: Question, change: Routine, cents: 0, status: Pending, waited: 0 }
  { ...asked, delivered: sent(asked) }
pure def canRaiseApproval(a: Ask, by: Actor, cents: int): bool = by == Agent and a.status == Unasked and cents >= 0
pure def raiseApproval(a: Ask, by: Actor, change: Change, cents: int): Ask =
  val asked = { ...a, kind: Approval, change: change, cents: cents, status: Pending, waited: 0 }
  { ...asked, delivered: sent(asked) }
```

### Nothing is sent to a channel that is not paired, and a pending request is sent as soon as it may be

```quint
pure def alwaysSentOnlyToAPairedChannel(a: Ask): bool =
  a.delivered.forall(c => a.paired.contains(c) and a.status != Unasked)
pure def alwaysSentAsSoonAsItMayBe(a: Ask): bool =
  (a.status == Pending and maySend(a)) implies a.paired.subseteq(a.delivered)
```

### During quiet hours only an urgent request is sent, and the rest arrive when they end

Urgent is the owner's mark on a kind of request, never the request's own
claim, and a request held back is sent the moment its kind is marked. Only
the owner starts and ends quiet hours.

```quint
pure def canMarkUrgent(a: Ask, by: Actor): bool = by == Owner
pure def markUrgent(a: Ask, by: Actor, kind: Kind, urgent: bool): Ask =
  val marked = { ...a, urgentKinds: if (urgent) a.urgentKinds.union(Set(kind)) else a.urgentKinds.exclude(Set(kind)) }
  { ...marked, delivered: sent(marked) }
pure def canStartQuietHours(a: Ask, by: Actor): bool = by == Owner and not(a.quiet)
pure def startQuietHours(a: Ask, by: Actor): Ask = { ...a, quiet: true }
pure def canEndQuietHours(a: Ask, by: Actor): bool = by == Owner and a.quiet
pure def endQuietHours(a: Ask, by: Actor): Ask =
  val woken = { ...a, quiet: false }
  { ...woken, delivered: sent(woken) }

pure def stepQuietHoursHoldBackWhatIsNotUrgent(before: Ask, after: Ask): bool =
  (after.quiet and not(after.delivered.subseteq(before.delivered))) implies after.urgentKinds.contains(after.kind)
pure def stepOnlyTheOwnerMarksWhatIsUrgent(before: Ask, via: str, after: Ask): bool =
  via == "markUrgent" or
  (after.urgentKinds.subseteq(before.urgentKinds) and before.urgentKinds.subseteq(after.urgentKinds))
```

### A question is answered by the owner's reply on a channel it was sent to, or in a session

Only a request the owner settled names a channel, and a given approval that
later expired still names where it was given. A reply by push, Telegram or
email came from that very channel, which the request had been sent to.

```quint
pure def reachedOn(channel: Channel, a: Ask): bool =
  channel == Session or (remote(channel) and a.delivered.contains(channel))
pure def canAnswer(a: Ask, by: Actor, channel: Channel): bool =
  by == Owner and a.status == Pending and a.kind == Question and reachedOn(channel, a)
pure def answer(a: Ask, by: Actor, channel: Channel): Ask = { ...a, status: Answered, answeredOn: channel }
pure def settledByOwner(a: Ask): bool = a.status == Answered or a.status == Approved or a.status == Refused

pure def alwaysRepliesComeFromWhereItWasSent(a: Ask): bool =
  (settledByOwner(a) implies a.answeredOn != NoChannel) and
  (a.answeredOn != NoChannel implies (settledByOwner(a) or a.status == Expired)) and
  (a.answeredOn == NoChannel or reachedOn(a.answeredOn, a))
```

### A question can be answered from Telegram, and quiet hours can hold a request back

```quint
pure def sometimesAnsweredByAReply(a: Ask): bool = a.status == Answered and a.answeredOn == Telegram
pure def sometimesHeldBackByQuietHours(a: Ask): bool =
  a.status == Pending and a.quiet and a.paired.exists(c => not(a.delivered.contains(c)))
pure val eval_witness_sometimesAnsweredByAReply = (
  ("pairChannel", Owner, Session, Telegram), ("raiseQuestion", Agent), ("answer", Owner, Telegram))
```

## Story: Step up for anything risky

> As the owner, I want anything risky to wait for my passkey, for one action
> and for one day only, so that a stolen phone or a forged reply cannot
> deploy, delete or spend.

### By default production deploys, store submissions, deletions, secret changes and any spend above $5 need approval

Routine work under the spend limit needs none. An agent's work goes ahead
without asking only when the owner's setting says it needs no approval.

```quint
pure def needsApproval(needing: Set[Change], limit: int, change: Change, cents: int): bool =
  needing.contains(change) or cents > limit
pure def neededByDefault(change: Change, cents: int): bool = needsApproval(initial.needing, initial.limit, change, cents)

pure def lawTheDefaultIsTheListAndAnySpendAboveFiveDollars(cents: int): bool =
  neededByDefault(ProductionDeploy, cents) and neededByDefault(StoreSubmission, cents) and
  neededByDefault(Deletion, cents) and neededByDefault(EditSecrets, cents) and
  (neededByDefault(Routine, cents) iff cents > 500)

pure def canProceed(a: Ask, by: Actor, change: Change, cents: int): bool =
  by == Agent and cents >= 0 and not(needsApproval(a.needing, a.limit, change, cents))
pure def proceed(a: Ask, by: Actor, change: Change, cents: int): Ask = a
```

### What needs approval is the owner's setting

Only the owner, from a signed-in session, puts a change on the list, takes
it off or sets the spend limit, so an agent cannot excuse its own work.

```quint
pure def canRequireApproval(a: Ask, by: Actor, origin: Channel): bool = by == Owner and origin == Session
pure def requireApproval(a: Ask, by: Actor, origin: Channel, change: Change, required: bool): Ask =
  { ...a, needing: if (required) a.needing.union(Set(change)) else a.needing.exclude(Set(change)) }
pure def canSetSpendLimit(a: Ask, by: Actor, origin: Channel, cents: int): bool =
  by == Owner and origin == Session and cents >= 0
pure def setSpendLimit(a: Ask, by: Actor, origin: Channel, cents: int): Ask = { ...a, limit: cents }

pure def stepOnlyTheOwnersSettingChangesWhatNeedsApproval(before: Ask, via: str, after: Ask): bool =
  via == "requireApproval" or via == "setSpendLimit" or (after.limit == before.limit and
    after.needing.subseteq(before.needing) and before.needing.subseteq(after.needing))

pure def sometimesRoutineWorkNeedsApprovalAndDeletionsDoNot(a: Ask): bool =
  a.needing.contains(Routine) and not(a.needing.contains(Deletion)) and a.limit < spendLimit
pure val eval_witness_sometimesRoutineWorkNeedsApprovalAndDeletionsDoNot = (("setSpendLimit", Owner, Session, 0),
  ("requireApproval", Owner, Session, Routine, true), ("requireApproval", Owner, Session, Deletion, false))
```

### Only the owner presents a passkey, on the approval page of a pending risky approval

The page is opened in a session; a reply cannot present a passkey.

```quint
pure def canPresentPasskey(a: Ask, by: Actor, origin: Channel): bool =
  by == Owner and origin == Session and a.status == Pending and isRisky(a) and not(a.passkey)
pure def presentPasskey(a: Ask, by: Actor, origin: Channel): Ask = { ...a, passkey: true }
```

### Only the owner gives or refuses an approval, and gives a risky one only in a session, after the passkey

Refusing is always safe, so a reply is enough to refuse.

```quint
pure def canApprove(a: Ask, by: Actor, channel: Channel): bool =
  by == Owner and a.status == Pending and a.kind == Approval and reachedOn(channel, a) and
  (isRisky(a) implies (channel == Session and a.passkey))
pure def approve(a: Ask, by: Actor, channel: Channel): Ask = { ...a, status: Approved, answeredOn: channel }

pure def canRefuse(a: Ask, by: Actor, channel: Channel): bool =
  by == Owner and a.status == Pending and a.kind == Approval and reachedOn(channel, a)
pure def refuse(a: Ask, by: Actor, channel: Channel): Ask = { ...a, status: Refused, answeredOn: channel }
```

### A risky approval is never given by a text reply

What is risky is what needs approval by default, whatever the owner's
setting says now. Only an approval is risky, given, refused or expired; only
a question is answered; and a passkey is presented only for a risky approval.

```quint
pure def lawRiskyIsWhatNeedsApprovalByDefault(change: Change, cents: int): bool =
  risky(change, cents) iff neededByDefault(change, cents)

pure def alwaysRiskyIsGivenOnlyWithAPasskey(a: Ask): bool =
  ((a.status == Approved and isRisky(a)) implies (a.passkey and a.answeredOn == Session)) and
  (a.passkey implies (isRisky(a) and a.status != Unasked)) and (isRisky(a) implies a.kind == Approval)
pure def alwaysEachKindIsSettledItsOwnWay(a: Ask): bool =
  (a.status == Answered implies a.kind == Question) and
  ((a.status == Approved or a.status == Refused or a.status == Expired) implies a.kind == Approval)
```

### An approval expires after 24 hours, and a question waits as long as it takes

The day runs from the moment the approval is raised and does not stop when
it is given: a given approval that is not used within the day expires too.

```quint
pure val expiry = 24
pure val hoursValues = Set(1, 12, 23, 24, 48)
pure def atMost(n: int, cap: int): int = if (n < cap) n else cap

pure def canElapse(a: Ask, hours: int): bool =
  hours > 0 and a.kind == Approval and (a.status == Pending or (a.status == Approved and not(a.spent)))
pure def elapse(a: Ask, hours: int): Ask =
  val total = atMost(a.waited + hours, expiry)
  if (total >= expiry) { ...a, waited: total, status: Expired } else { ...a, waited: total }

pure def alwaysALiveApprovalIsUnderADayOld(a: Ask): bool =
  0 <= a.waited and a.waited <= expiry and (a.status == Expired implies a.waited >= expiry) and
  ((a.status == Pending or a.status == Approved) implies a.waited < expiry)

pure def sometimesGivenButExpiredUnused(a: Ask): bool = a.status == Expired and a.answeredOn == Session
pure val eval_witness_sometimesGivenButExpiredUnused = (("raiseApproval", Agent, Deletion, 0),
  ("presentPasskey", Owner, Session), ("approve", Owner, Session), ("elapse", 24, Owner))
```

### Once answered, given, refused or expired, a request is never settled again

The one move left is that a given approval not yet used can expire.

```quint
pure def stepSettledStaysSettled(before: Ask, after: Ask): bool =
  (before.status != Unasked and before.status != Pending) implies
    (after.answeredOn == before.answeredOn and (after.status == before.status or
      (before.status == Approved and not(before.spent) and after.status == Expired)))
```

### An approval is for one action

Only a given approval that has not expired lets its action go ahead, once.

```quint
pure def canPerform(a: Ask): bool = a.status == Approved and not(a.spent)
pure def perform(a: Ask): Ask = { ...a, spent: true }
pure def alwaysOnlyAGivenApprovalIsSpent(a: Ask): bool = a.spent implies a.status == Approved
pure def stepASpentApprovalStaysSpent(before: Ask, after: Ask): bool = before.spent implies after.spent
```

### A risky action can be done after a passkey, a plain approval given by a reply, and an unanswered one expires

```quint
pure def sometimesRiskyActionDone(a: Ask): bool = isRisky(a) and a.spent
pure def sometimesApprovedByAReply(a: Ask): bool = a.status == Approved and a.answeredOn == Email
pure def sometimesExpiredUnanswered(a: Ask): bool = a.status == Expired and a.answeredOn == NoChannel
pure val eval_witness_sometimesRiskyActionDone = (("raiseApproval", Agent, ProductionDeploy, 0),
  ("presentPasskey", Owner, Session), ("approve", Owner, Session), ("perform", Agent))
pure val eval_witness_sometimesApprovedByAReply = (
  ("pairChannel", Owner, Session, Email), ("raiseApproval", Agent, Routine, 499), ("approve", Owner, Email))
```
