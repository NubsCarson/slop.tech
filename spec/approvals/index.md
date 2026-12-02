# Messaging and approvals

One request that waits on a person: a question an agent asks, or an approval
for one action. It reaches the person on a channel they paired, keeps to
their quiet hours, and, when it is risky, is given only with a passkey.
Times are whole hours. Why: [PRD, Messaging and approvals](../product/prd.md#messaging-and-approvals).

## Story: Answer from anywhere

> As a builder, I want my agents' questions to reach me by push, Telegram or
> email, and to answer with a reply, so that work does not wait until I am
> back at my desk.

### A request is a question or an approval, and waits until it is settled

It also knows whether it is risky and urgent, the channel it was settled
on, whether the person's channel is paired, whether a passkey was presented,
the hours it has waited, whether quiet hours are on, whether it was sent,
and whether the action it approved was done.

```quint
type Actor = Owner | Agent
type Kind = Question | Approval
type Status = Unasked | Pending | Answered | Approved | Refused | Expired
type Channel = NoChannel | Push | Telegram | Email | Session
type Ask = {
  kind: Kind, risky: bool, urgent: bool, status: Status, answeredOn: Channel, paired: bool,
  passkey: bool, waited: int, quiet: bool, delivered: bool, spent: bool
}

pure val initial: Ask = {
  kind: Question, risky: false, urgent: false, status: Unasked, answeredOn: NoChannel, paired: false,
  passkey: false, waited: 0, quiet: false, delivered: false, spent: false
}
```

### A channel is paired once, by the owner, from a signed-in session

A request already pending is sent to the new channel, unless quiet hours
hold it back.

```quint
pure def mayInterrupt(quiet: bool, urgent: bool): bool = not(quiet) or urgent

pure def canPairChannel(a: Ask, by: Actor, origin: Channel): bool =
  by == Owner and origin == Session and not(a.paired)
pure def pairChannel(a: Ask, by: Actor, origin: Channel): Ask =
  { ...a, paired: true, delivered: a.status == Pending and mayInterrupt(a.quiet, a.urgent) }
```

### An agent raises one question or one approval, and only an approval can be risky

```quint
pure def canRaise(a: Ask, kind: Kind, risky: bool): bool = a.status == Unasked and (risky implies kind == Approval)
pure def raise(a: Ask, kind: Kind, risky: bool, urgent: bool): Ask =
  { ...a, kind: kind, risky: risky, urgent: urgent, status: Pending, waited: 0,
    delivered: a.paired and mayInterrupt(a.quiet, urgent) }
```

### Nothing is sent to a channel that is not paired, and a pending request is sent as soon as it may be

```quint
pure def alwaysSentOnlyToAPairedChannel(a: Ask): bool = a.delivered implies (a.paired and a.status != Unasked)

pure def alwaysSentAsSoonAsItMayBe(a: Ask): bool =
  (a.status == Pending and a.paired and mayInterrupt(a.quiet, a.urgent)) implies a.delivered
```

### During quiet hours only an urgent request is sent, and the rest arrive when they end

```quint
pure def canStartQuietHours(a: Ask): bool = not(a.quiet)
pure def startQuietHours(a: Ask): Ask = { ...a, quiet: true }

pure def canEndQuietHours(a: Ask): bool = a.quiet
pure def endQuietHours(a: Ask): Ask =
  { ...a, quiet: false, delivered: a.delivered or (a.status == Pending and a.paired) }

pure def stepQuietHoursHoldBackWhatIsNotUrgent(before: Ask, after: Ask): bool =
  (after.delivered and not(before.delivered) and after.quiet) implies after.urgent
```

### A question is answered by the owner's reply on a channel it was sent to, or in a session

Only a request the owner settled names a channel, and a reply by push,
Telegram or email came from a channel the request had reached.

```quint
pure def reachedOn(channel: Channel, a: Ask): bool =
  channel == Session or (channel != NoChannel and a.delivered)

pure def canAnswer(a: Ask, by: Actor, channel: Channel): bool =
  by == Owner and a.status == Pending and a.kind == Question and reachedOn(channel, a)
pure def answer(a: Ask, by: Actor, channel: Channel): Ask = { ...a, status: Answered, answeredOn: channel }

pure def settledByOwner(a: Ask): bool =
  a.status == Answered or a.status == Approved or a.status == Refused

pure def alwaysRepliesComeFromWhereItWasSent(a: Ask): bool =
  (settledByOwner(a) iff (a.answeredOn != NoChannel)) and
  ((a.answeredOn != NoChannel and a.answeredOn != Session) implies a.delivered)
```

### A question can be answered from Telegram, and quiet hours can hold a request back

```quint
pure def sometimesAnsweredByAReply(a: Ask): bool = a.status == Answered and a.answeredOn == Telegram
pure def sometimesHeldBackByQuietHours(a: Ask): bool =
  a.status == Pending and a.paired and a.quiet and not(a.delivered)

pure val eval_witness_sometimesAnsweredByAReply = (
  ("pairChannel", Owner, Session), ("raise", Question, false, false, Agent), ("answer", Owner, Telegram))
```

## Story: Step up for anything risky

> As the owner, I want anything risky to wait for my passkey, for one action
> and for one day only, so that a stolen phone or a forged reply cannot
> deploy, delete or spend.

### By default production deploys, store submissions, deletions, secret changes and any spend above $5 need approval

Routine work under the spend limit needs none. Spend is in cents.

```quint
type Change = ProductionDeploy | StoreSubmission | Deletion | EditSecrets | Routine

pure val spendLimit = 500
pure val centsValues = Set(0, 499, 500, 501, 10000)

pure def needsApproval(change: Change, cents: int): bool = change != Routine or cents > spendLimit

pure def lawOnlyRoutineWorkUnderTheSpendLimitGoesAhead(change: Change, cents: int): bool =
  not(needsApproval(change, cents)) iff (change == Routine and cents <= spendLimit)
```

### Only the owner presents a passkey, on the approval page of a pending risky approval

```quint
pure def canPresentPasskey(a: Ask, by: Actor): bool =
  by == Owner and a.status == Pending and a.risky and not(a.passkey)
pure def presentPasskey(a: Ask, by: Actor): Ask = { ...a, passkey: true }
```

### Only the owner gives or refuses an approval, and gives a risky one only in a session, after the passkey

Refusing is always safe, so a reply is enough to refuse.

```quint
pure def canApprove(a: Ask, by: Actor, channel: Channel): bool =
  by == Owner and a.status == Pending and a.kind == Approval and reachedOn(channel, a) and
  (a.risky implies (channel == Session and a.passkey))
pure def approve(a: Ask, by: Actor, channel: Channel): Ask = { ...a, status: Approved, answeredOn: channel }

pure def canRefuse(a: Ask, by: Actor, channel: Channel): bool =
  by == Owner and a.status == Pending and a.kind == Approval and reachedOn(channel, a)
pure def refuse(a: Ask, by: Actor, channel: Channel): Ask = { ...a, status: Refused, answeredOn: channel }
```

### A risky approval is never given by a text reply

Only an approval is risky, given, refused or expired; only a question is
answered; and a passkey is presented only for a risky approval.

```quint
pure def alwaysRiskyIsGivenOnlyWithAPasskey(a: Ask): bool =
  ((a.status == Approved and a.risky) implies (a.passkey and a.answeredOn == Session)) and
  (a.passkey implies (a.risky and a.status != Unasked)) and (a.risky implies a.kind == Approval)

pure def alwaysEachKindIsSettledItsOwnWay(a: Ask): bool =
  (a.status == Answered implies a.kind == Question) and
  ((a.status == Approved or a.status == Refused or a.status == Expired) implies a.kind == Approval)
```

### An approval expires after 24 hours, and a question waits as long as it takes

```quint
pure val expiry = 24
pure val hoursValues = Set(1, 12, 23, 24, 48)

pure def atMost(n: int, cap: int): int = if (n < cap) n else cap

pure def canElapse(a: Ask, hours: int): bool = hours > 0 and a.status == Pending and a.kind == Approval
pure def elapse(a: Ask, hours: int): Ask =
  val total = atMost(a.waited + hours, expiry)
  if (total >= expiry) { ...a, waited: total, status: Expired } else { ...a, waited: total }

pure def alwaysAPendingApprovalIsUnderADayOld(a: Ask): bool =
  0 <= a.waited and a.waited <= expiry and (a.status == Pending implies a.waited < expiry) and
  (a.status == Expired implies a.waited >= expiry)
```

### Once answered, given, refused or expired, a request is never settled again

```quint
pure def stepSettledStaysSettled(before: Ask, after: Ask): bool =
  (before.status != Unasked and before.status != Pending) implies
    (after.status == before.status and after.answeredOn == before.answeredOn)
```

### An approval is for one action

Only a given approval lets its action go ahead, once.

```quint
pure def canPerform(a: Ask): bool = a.status == Approved and not(a.spent)
pure def perform(a: Ask): Ask = { ...a, spent: true }

pure def alwaysOnlyAGivenApprovalIsSpent(a: Ask): bool = a.spent implies a.status == Approved
pure def stepASpentApprovalStaysSpent(before: Ask, after: Ask): bool = before.spent implies after.spent
```

### A risky action can be done after a passkey, a plain approval given by a reply, and an unanswered one expires

```quint
pure def sometimesRiskyActionDone(a: Ask): bool = a.risky and a.spent
pure def sometimesApprovedByAReply(a: Ask): bool = a.status == Approved and a.answeredOn == Email
pure def sometimesExpiredUnanswered(a: Ask): bool = a.status == Expired

pure val eval_witness_sometimesRiskyActionDone = (
  ("raise", Approval, true, false, Agent), ("presentPasskey", Owner), ("approve", Owner, Session), ("perform", Owner))
```
