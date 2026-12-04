# System: leases and charges

An organization's work is done by containers and paid for from its wallet.
The parts are the machines their own areas define, used here under names:
the wallet ([Billing](../billing/)), the organization
([Identity](../identity/)) and two containers of one project
([Containers](../containers/)). This spec says what none of them can say
alone: a container works only on a lease its organization granted, a lease
lasts one quantum, each reading of a container's work is charged once
however often it arrives, and once the organization may no longer work,
every lease ends within one quantum. Messages between the cells are
repeated and reordered, never lost.

The control plane hands two of these definitions to the cell runtime:
`quantum` is the length of a lease and `mayWork` decides each renewal,
reading the wallet as the box's project sees it. The containers host ends a
run and hibernates its box at the end of a lease that was not renewed, which
is why time never passes a lease a box is still awake on.

This spec requires a lease protocol the cell runtime does not run yet. A box
must ask for a lease only once it has sent a reading of all the work it has
done, naming the minute it asked and the number of that reading, and its
organization must grant one only once it has taken that reading, running one
quantum from the minute the box asked. Under that protocol nothing waits on
how fast a message travels: a late reading only delays a lease, so whatever
a box did that its organization has not yet charged was done within one
lease, and a stop absorbs at most one quantum of each box's work. The kit's
runtime today asks without a minute or a reading, may ask with work
unreported, and grants one quantum from the minute the organization reads
the ask without waiting for any reading; its frozen ask signal cannot carry
what the protocol needs. Under it a late ask or a late reading lets a stop
absorb more than one quantum of a box's work, with no bound when messages
are late without bound.

The change the kit's owner (W1-KIT) and the planner must make, sent to them
as a message, is this. The ask signal carries the minute the box asked and
the number of the box's last reading. The container's cell asks only in the
commit that sends a reading of all its work so far, or when no work is
unreported. The organization's cell refuses at once when it may not work;
when it may, it keeps the ask until it has taken the reading the ask names,
and then grants a lease ending one quantum after the minute the box asked,
or after its own minute if that is earlier. `mayWork` stays the control
plane's to decide. Until the kit makes this change, the rules below are the
contract its leases are checked against, not a description of them, and the
conformance driver for leases cannot pass.

## Story: Work runs only while the organization may pay for it

> As an organization's owner, I want every container to stop working soon
> after we run out of money, reach a cap or are suspended, even when the
> messages that would tell it are late, so that work never runs on unpaid.

### A box asks its organization for a lease, and the organization answers each ask

This is the protocol the introduction requires and the kit's runtime does
not run yet. A box asks only when it has no work left unreported, and its
ask names the minute it asked and the number of its last reading. The organization's
cell answers an ask from what its wallet and its standing say at the moment
it reads the ask. While the organization may work, it answers only once it
has taken the reading the ask names, and grants a lease of one quantum, ten
minutes, from the minute the box asked. A box keeps one ask in flight at a
time; the network may still repeat it.

```quint
import billing as B from "../billing"
import identity as I from "../identity"
import containers as C from "../containers"
import prices as P from "../billing/prices"

type Kind = Ask | Grant | Refuse | Reading
type Msg = { kind: Kind, box: int, until: int, reading: int, at: int, work: int }
type Box = {
  worked: int, until: int, asking: bool, reported: int, readings: int, pending: int, absorbedThisStop: int
}
type System = {
  wallet: B::Wallet, org: I::Org, c0: C::Container, c1: C::Container, box0: Box, box1: Box, now: int, net: List[Msg],
  taken0: int, taken1: int, metered: int, charged: int, absorbed: int,
  repeats: int, stoppedSince: int, stops: int
}

pure val quantum = 10
pure val minute = 60
pure val noBox: Box = { worked: 0, until: 0, asking: false, reported: 0, readings: 0, pending: 0, absorbedThisStop: 0 }
pure val noMsg: Msg = { kind: Reading, box: -1, until: 0, reading: 0, at: 0, work: 0 }
pure val initial: System = {
  wallet: B::initial, org: I::initial, c0: C::initial, c1: C::initial, box0: noBox, box1: noBox, now: 0, net: List(),
  taken0: 0, taken1: 0, metered: 0, charged: 0, absorbed: 0,
  repeats: 0, stoppedSince: 0, stops: 0
}
pure val iValues = Set(0, 1)
pure val jValues = Set(0, 1, 2, 3)

pure def boxAt(s: System, i: int): Box = if (i == 0) s.box0 else s.box1
pure def placed(i: int, s: System, b: Box): System = if (i == 0) { ...s, box0: b } else { ...s, box1: b }
pure def msgAt(s: System, j: int): Msg = s.net.nthOr(j, noMsg)
pure def inNet(s: System, j: int): bool = j >= 0 and j < s.net.length()
pure def isBox(i: int): bool = i == 0 or i == 1
pure def mayWork(w: B::Wallet, o: I::Org): bool =
  not(w.buildsPaused) and not(w.projectPaused) and not(o.suspended) and o.phase == I::Active

pure def takenOf(s: System, i: int): int = if (i == 0) s.taken0 else s.taken1
pure def unread(s: System, i: int): int = boxAt(s, i).worked - boxAt(s, i).reported

pure def canAsk(s: System, i: int): bool = and {
  isBox(i), (if (i == 0) s.c0.phase else s.c1.phase) != C::Destroyed, not(boxAt(s, i).asking), unread(s, i) == 0,
}
pure def ask(s: System, i: int): System =
  val b = boxAt(s, i)
  val m = { ...noMsg, kind: Ask, box: i, reading: b.readings, at: s.now, work: b.worked }
  placed(i, { ...s, net: s.net.append(m) }, { ...b, asking: true })

pure def canAnswer(s: System, j: int): bool = and {
  inNet(s, j), msgAt(s, j).kind == Ask,
  not(mayWork(s.wallet, s.org)) or takenOf(s, msgAt(s, j).box) >= msgAt(s, j).reading,
}
pure def answer(s: System, j: int): System =
  val m = msgAt(s, j)
  val reply = if (mayWork(s.wallet, s.org)) { ...m, kind: Grant, until: m.at + quantum } else { ...m, kind: Refuse }
  { ...s, net: s.net.removeAt(j).append(reply) }
```

### A grant only ever extends a lease, and a refusal leaves it to run out

```quint
pure def canTake(s: System, j: int): bool = inNet(s, j) and (msgAt(s, j).kind == Grant or msgAt(s, j).kind == Refuse)
pure def take(s: System, j: int): System =
  val m = msgAt(s, j)
  val b = boxAt(s, m.box)
  val until = if (m.kind == Grant and m.until > b.until) m.until else b.until
  placed(m.box, { ...s, net: s.net.removeAt(j) }, { ...b, until: until, asking: false })
```

### A box starts, wakes or takes a run only on a live lease

Restoring, ending a run, hibernating and being destroyed need no lease:
each is under its own container rule and nothing more. Going to sleep when
idle is the containers spec's own business and leaves leases alone, so it is
not repeated here.

```quint
pure def live(b: Box, now: int): bool = b.until > now

pure def canProvision(s: System, i: int): bool = isBox(i) and live(boxAt(s, i), s.now) and (if (i == 0) C::canProvision(s.c0) else C::canProvision(s.c1))
pure def provision(s: System, i: int): System = if (i == 0) { ...s, c0: C::provision(s.c0) } else { ...s, c1: C::provision(s.c1) }
pure def canWake(s: System, i: int): bool = isBox(i) and live(boxAt(s, i), s.now) and (if (i == 0) C::canWake(s.c0) else C::canWake(s.c1))
pure def wake(s: System, i: int): System = if (i == 0) { ...s, c0: C::wake(s.c0) } else { ...s, c1: C::wake(s.c1) }
pure def canStartRun(s: System, i: int): bool = isBox(i) and live(boxAt(s, i), s.now) and (if (i == 0) C::canStartRun(s.c0) else C::canStartRun(s.c1))
pure def startRun(s: System, i: int): System = if (i == 0) { ...s, c0: C::startRun(s.c0) } else { ...s, c1: C::startRun(s.c1) }

pure def canRestore(s: System, i: int): bool = isBox(i) and (if (i == 0) C::canRestore(s.c0) else C::canRestore(s.c1))
pure def restore(s: System, i: int): System = if (i == 0) { ...s, c0: C::restore(s.c0) } else { ...s, c1: C::restore(s.c1) }
pure def canEndRun(s: System, i: int): bool = isBox(i) and (if (i == 0) C::canEndRun(s.c0) else C::canEndRun(s.c1))
pure def endRun(s: System, i: int): System = if (i == 0) { ...s, c0: C::endRun(s.c0) } else { ...s, c1: C::endRun(s.c1) }
pure def canHibernate(s: System, i: int): bool = isBox(i) and (if (i == 0) C::canHibernate(s.c0) else C::canHibernate(s.c1))
pure def hibernate(s: System, i: int): System = if (i == 0) { ...s, c0: C::hibernate(s.c0) } else { ...s, c1: C::hibernate(s.c1) }
pure def canDestroy(s: System, i: int): bool = isBox(i) and (if (i == 0) C::canDestroy(s.c0) else C::canDestroy(s.c1))
pure def destroy(s: System, i: int): System = if (i == 0) { ...s, c0: C::destroy(s.c0) } else { ...s, c1: C::destroy(s.c1) }
```

### Time passes a minute at a time, never past a lease a box is still awake on

At the end of a lease that was not renewed, the container's cell ends the
run and puts the box to sleep before time moves on. Time never waits for a
message. Each minute a box is ready or busy counts as a minute worked: at
least what the container's own rule bills for it, so a bound on worked
minutes bounds the bill.

```quint
pure def awake(s: System, i: int): bool =
  if (i == 0) s.c0.phase == C::Provisioning or s.c0.phase == C::Ready or s.c0.phase == C::Busy
  else s.c1.phase == C::Provisioning or s.c1.phase == C::Ready or s.c1.phase == C::Busy

pure def canPassAMinute(s: System): bool = and {
  not(awake(s, 0)) or s.box0.until > s.now + 1,
  not(awake(s, 1)) or s.box1.until > s.now + 1,
}
pure def working(s: System, i: int): bool =
  if (i == 0) s.c0.phase == C::Ready or s.c0.phase == C::Busy else s.c1.phase == C::Ready or s.c1.phase == C::Busy
pure def workedFor(s: System, i: int): Box =
  val b = boxAt(s, i)
  if (working(s, i)) { ...b, worked: b.worked + minute } else b
pure def passAMinute(s: System): System = { ...s, now: s.now + 1, box0: workedFor(s, 0), box1: workedFor(s, 1) }
```

### The world: an email verified, a card added, a top-up, a cap changed, another project spending, a suspension

Each is the part's own step under its own rule. After each, the
organization either may work or has stopped since a known minute.

```quint
pure def withParts(w: B::Wallet, o: I::Org, s: System): System =
  val parts = { ...s, wallet: w, org: o }
  if (mayWork(w, o)) {
    ...parts, stoppedSince: -1, box0: { ...s.box0, absorbedThisStop: 0 }, box1: { ...s.box1, absorbedThisStop: 0 },
  }
  else if (s.stoppedSince < 0) { ...parts, stoppedSince: s.now, stops: s.stops + 1 }
  else parts

pure val cardValues = Set(4242)
pure val amountValues = Set(1000)
pure val capValues = Set(400, 5000)
pure val costValues = Set(50, 500)

pure def canVerifyEmail(s: System): bool = B::canVerifyEmail(s.wallet)
pure def verifyEmail(s: System): System = withParts(B::verifyEmail(s.wallet), s.org, s)
pure def canAddCard(s: System, card: int): bool = B::canReplaceCard(s.wallet, card, I::Owner)
pure def addCard(s: System, card: int): System = withParts(B::replaceCard(s.wallet, card, I::Owner), s.org, s)
pure def canTopUp(s: System, amount: int): bool = B::canTopUp(s.wallet, amount, I::Owner)
pure def topUp(s: System, amount: int): System = withParts(B::topUp(s.wallet, amount, I::Owner), s.org, s)
pure def canChangeCap(s: System, cap: int): bool = B::canChangeCap(s.wallet, cap, I::Owner)
pure def changeCap(s: System, cap: int): System = withParts(B::changeCap(s.wallet, cap, I::Owner), s.org, s)
pure def canSpendElsewhere(s: System, cost: int): bool = B::canCharge(s.wallet, cost, P::Building, false)
pure def spendElsewhere(s: System, cost: int): System = withParts(B::charge(s.wallet, cost, P::Building, false), s.org, s)
pure def canSuspend(s: System): bool = I::canSuspend(s.org, I::Staff)
pure def suspend(s: System): System = withParts(s.wallet, I::suspend(s.org, I::Staff), s)
pure def canReinstate(s: System): bool = I::canReinstate(s.org, I::Staff)
pure def reinstate(s: System): System = withParts(s.wallet, I::reinstate(s.org, I::Staff), s)
```

### The network repeats any message and delivers in any order

```quint
pure def canRepeat(s: System, j: int): bool = inNet(s, j)
pure def repeat(s: System, j: int): System = { ...s, net: s.net.append(msgAt(s, j)) }
```

### Every awake box holds a live lease

```quint
pure def alwaysEveryAwakeBoxHoldsALiveLease(s: System): bool = and {
  not(awake(s, 0)) or s.box0.until > s.now,
  not(awake(s, 1)) or s.box1.until > s.now,
}
```

### No lease reaches more than one quantum past now

A grant in flight carries the end the organization gave it when it
answered, one quantum after a minute that had already come, and a box keeps
the latest end it took.

```quint
pure def alwaysNoLeaseReachesPastAQuantum(s: System): bool = and {
  s.box0.until <= s.now + quantum,
  s.box1.until <= s.now + quantum,
  s.net.every(m => m.kind != Grant or m.until <= s.now + quantum),
}
```

### The organization has stopped exactly when it may not work, since a minute that has passed

The clock starts at minute zero, so a stop is always at a minute that
has already come.

```quint
pure def alwaysStoppedExactlyWhenItMayNotWork(s: System): bool = and {
  (s.stoppedSince >= 0) iff not(mayWork(s.wallet, s.org)),
  0 <= s.now,
  s.stoppedSince <= s.now,
  s.stoppedSince >= 0 or (s.box0.absorbedThisStop == 0 and s.box1.absorbedThisStop == 0),
}
```

### Once the organization may not work, every lease and every grant in flight ends within one quantum

```quint
pure def alwaysLeasesEndWithinAQuantumOfAStop(s: System): bool =
  s.stoppedSince < 0 or and {
    s.box0.until <= s.stoppedSince + quantum,
    s.box1.until <= s.stoppedSince + quantum,
    s.net.every(m => m.kind != Grant or m.until <= s.stoppedSince + quantum),
  }
```

### A quantum after a stop, no box is awake

```quint
pure def alwaysNothingAwakeAQuantumAfterAStop(s: System): bool =
  s.stoppedSince < 0 or s.now < s.stoppedSince + quantum or (not(awake(s, 0)) and not(awake(s, 1)))
```

## Story: Pay once for what was used

> As an organization's owner, I want each second a container worked to be
> on the bill once, even when the message that reports it is repeated or
> late, and I want to know that what the platform forgives after we stop is
> small.

### A box reports its work since its last report under a new number, one report at a time

A reading costs one cent a second of the work it reports. The box keeps
the reading until its organization has taken it.

```quint
pure def reporting(s: System, i: int): bool = takenOf(s, i) < boxAt(s, i).readings
pure def inFlight(s: System, i: int): int = if (reporting(s, i)) boxAt(s, i).pending else 0

pure def canMeter(s: System, i: int): bool = isBox(i) and unread(s, i) > 0 and not(reporting(s, i))
pure def meter(s: System, i: int): System =
  val b = boxAt(s, i)
  val work = unread(s, i)
  val reading = { ...noMsg, kind: Reading, box: i, reading: b.readings + 1 }
  placed(i, { ...s, net: s.net.append(reading), metered: s.metered + work },
    { ...b, reported: b.worked, readings: b.readings + 1, pending: work })
```

### A reading is taken once; a repeat changes nothing; a reading the wallet refuses is absorbed

The organization's cell takes a box's readings in order and keeps the
number of the last it took, so a repeat of a reading it took is ignored.
Billing refuses a building charge while builds are paused, yet the work
the reading reports ran on a lease granted before the pause: the platform
absorbs it, and the next rules bound what that costs.

```quint
pure def tookOne(i: int, s: System): System = if (i == 0) { ...s, taken0: s.taken0 + 1 } else { ...s, taken1: s.taken1 + 1 }
pure def absorbing(i: int, cost: int, s: System): System =
  placed(i, { ...s, absorbed: s.absorbed + cost }, { ...boxAt(s, i), absorbedThisStop: boxAt(s, i).absorbedThisStop + cost })
pure def chargedFor(cost: int, s: System): System =
  withParts(B::charge(s.wallet, cost, P::Building, true), s.org, { ...s, charged: s.charged + cost })

pure def canChargeReading(s: System, j: int): bool = inNet(s, j) and msgAt(s, j).kind == Reading
pure def chargeReading(s: System, j: int): System =
  val m = msgAt(s, j)
  val rest = { ...s, net: s.net.removeAt(j) }
  val cost = boxAt(s, m.box).pending
  if (not(reporting(s, m.box)) or m.reading != takenOf(s, m.box) + 1) { ...rest, repeats: s.repeats + 1 }
  else if (B::canCharge(s.wallet, cost, P::Building, true)) chargedFor(cost, tookOne(m.box, rest))
  else absorbing(m.box, cost, tookOne(m.box, rest))
```

### Each reading is charged or absorbed once, and what was read is all charged, absorbed or still in flight

```quint
pure def alwaysEachReadingCountedOnce(s: System): bool = and {
  s.taken0 <= s.box0.readings, s.box0.readings <= s.taken0 + 1,
  s.taken1 <= s.box1.readings, s.box1.readings <= s.taken1 + 1,
  s.charged + s.absorbed + inFlight(s, 0) + inFlight(s, 1) == s.metered,
}
```

### A reading reports some work, and no box reports more than it did

```quint
pure def alwaysAReadingReportsSomeWork(s: System): bool = and {
  not(reporting(s, 0)) or s.box0.pending > 0,
  not(reporting(s, 1)) or s.box1.pending > 0,
  0 <= unread(s, 0), 0 <= s.box0.pending,
  0 <= unread(s, 1), 0 <= s.box1.pending,
}
```

### An ask names a minute that has come and a reading that covers all the box's work before it

The box's work since it asked is at most a minute's work a minute. The
reading an ask names covers all the work the box did before it asked, so
once its organization has taken that reading, everything before the ask is
charged or absorbed. The work the box had done when it asked rides with
the ask only for this rule; no cell reads it.

```quint
pure def askCovers(s: System, m: Msg): bool =
  val b = boxAt(s, m.box)
  and {
    m.at <= s.now,
    b.worked - m.work <= minute * (s.now - m.at),
    m.reading <= b.readings,
    m.reading < b.readings or m.work == b.reported,
    m.reading == b.readings or m.work + b.pending <= b.reported,
  }
pure def alwaysAnAskCoversTheWorkBeforeIt(s: System): bool = s.net.every(m => m.kind != Ask or askCovers(s, m))
```

### What a box may still cost during a stop is at most one quantum of work

What the platform absorbed of a box this stop, its work not yet charged or
absorbed, and the work any lease it holds or has in flight still lets it
do, come to at most one quantum of work. A grant runs one quantum from an
ask whose earlier work was all taken, and the box has worked at most a
minute a minute since it asked. Discovered by the proof: without this
budget the bound on what was absorbed is true but not inductive.

```quint
pure def atLeastZero(x: int): int = if (x > 0) x else 0
pure def accounted(s: System, i: int): int = boxAt(s, i).reported - inFlight(s, i)
pure def owed(s: System, i: int, until: int): int =
  boxAt(s, i).absorbedThisStop + boxAt(s, i).worked - accounted(s, i) + minute * atLeastZero(until - s.now)
pure def alwaysABoxOwesAtMostAQuantum(s: System): bool = and {
  owed(s, 0, s.box0.until) <= quantum * minute,
  owed(s, 1, s.box1.until) <= quantum * minute,
  s.net.every(m => m.kind != Grant or owed(s, m.box, m.until) <= quantum * minute),
}
```

### What the platform absorbs during one stop is at most one quantum of work a box

Billing refuses a building charge while paused, even for work done before
the pause, so a reading that arrives after a stop is absorbed however late
it is. Under the lease protocol this spec requires, each box's absorbed
work is still at most one quantum: everything it did before the ask its
last lease answered was taken before the stop, and that lease lets it work
one quantum at most. The kit's runtime does not run that protocol yet, so
this bound is proved of the protocol, not of the running code.

```quint
pure def alwaysAbsorbedWithinAQuantumPerStop(s: System): bool = and {
  0 <= s.box0.absorbedThisStop, s.box0.absorbedThisStop <= quantum * minute,
  0 <= s.box1.absorbedThisStop, s.box1.absorbedThisStop <= quantum * minute,
}
```

### Each part keeps its own rules

The wallet, the organization and each container change here only by their
own steps, under their own guards, so what each part's spec promises of
itself holds here too: no balance, credit or spend is negative, included
usage stays within what was paid for, builds are paused exactly at the cap
or with no funds, and a busy box has a run.

```quint
pure def alwaysEachPartKeepsItsRules(s: System): bool = and {
  B::alwaysNothingIsNegative(s.wallet), B::alwaysPausedAtTheCap(s.wallet),
  B::alwaysIncludedUsageWithinWhatWasPaidFor(s.wallet),
  C::alwaysBusyHasRun(s.c0), C::alwaysBusyHasRun(s.c1),
}
```

### Sometimes: work paused and slept, a repeated reading was ignored, a reading was absorbed, work resumed after a stop, an ask waited for its reading, a stop absorbed most of a quantum of one box's work

```quint
pure def sometimesPausedWorkSlept(s: System): bool =
  s.wallet.buildsPaused and s.stoppedSince >= 0 and s.c0.phase == C::Hibernated and s.box0.readings >= 1
pure def sometimesARepeatedReadingWasIgnored(s: System): bool = s.repeats >= 1
pure def sometimesAReadingWasAbsorbed(s: System): bool = s.absorbed > 0
pure def sometimesWorkResumedAfterAStop(s: System): bool = s.stops >= 2 and s.stoppedSince < 0 and s.c0.phase == C::Busy
pure def sometimesAnAskWaitedForItsReading(s: System): bool =
  mayWork(s.wallet, s.org) and msgAt(s, 1).kind == Ask and not(canAnswer(s, 1))
pure def sometimesAStopAbsorbedMostOfAQuantumOfOneBox(s: System): bool =
  s.box0.absorbedThisStop >= (quantum - 1) * minute

pure val eval_witness_sometimesAReadingWasAbsorbed = ("verifyEmail", ("ask", 0), ("answer", 0), ("take", 0),
  ("provision", 0), ("restore", 0), ("startRun", 0), "passAMinute", ("meter", 0), ("spendElsewhere", 500), ("chargeReading", 0))
pure val eval_witness_sometimesPausedWorkSlept = ("verifyEmail", ("ask", 0), ("answer", 0), ("take", 0),
  ("provision", 0), ("restore", 0), ("startRun", 0), "passAMinute", ("meter", 0), ("spendElsewhere", 500), ("chargeReading", 0),
  ("endRun", 0), ("hibernate", 0))
pure val eval_witness_sometimesWorkResumedAfterAStop = ("verifyEmail", ("ask", 0), ("answer", 0), ("take", 0),
  ("provision", 0), ("restore", 0), ("startRun", 0), "passAMinute", ("meter", 0), ("spendElsewhere", 500), ("chargeReading", 0),
  ("addCard", 4242), ("topUp", 1000))
pure val eval_witness_sometimesARepeatedReadingWasIgnored = ("verifyEmail", ("ask", 0), ("answer", 0), ("take", 0),
  ("provision", 0), ("restore", 0), ("startRun", 0), "passAMinute", ("meter", 0), ("repeat", 0), ("chargeReading", 0),
  ("chargeReading", 0))
pure val eval_witness_sometimesAnAskWaitedForItsReading = ("verifyEmail", ("ask", 0), ("answer", 0), ("take", 0),
  ("provision", 0), ("restore", 0), ("startRun", 0), "passAMinute", ("meter", 0), ("ask", 0))
pure val eval_witness_sometimesAStopAbsorbedMostOfAQuantumOfOneBox = ("verifyEmail", ("ask", 0), ("answer", 0), ("take", 0),
  ("provision", 0), ("restore", 0), ("startRun", 0), ("spendElsewhere", 500), "passAMinute", "passAMinute", "passAMinute",
  "passAMinute", "passAMinute", "passAMinute", "passAMinute", "passAMinute", "passAMinute", ("meter", 0), ("chargeReading", 0))
```
