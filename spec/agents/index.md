# Agents and subscriptions

What one person's new work runs on: their own subscription, in the vendor's
harness on their machine or in their own cloud box, or a key; and where it
goes when a limit hits. Two vendors stand for all of them, and the person
may hold a second account with the first. Usage is a percent of a window;
key spend is in cents. Why: [PRD, Agents and subscriptions](../product/prd.md#agents-and-subscriptions).

## Story: Bring my own subscriptions

> As a builder, I want my agents to think on the subscriptions I already pay
> for, signed in by me through the vendor's own flow, so that I pay nothing
> twice and my logins stay mine.

### New work runs on my machine, in my cloud box or by a key, or it waits

The record also holds the account new work uses, where the login lives,
whether a second account exists and its use was asked and agreed, the percent
used of each account's window, the key's spend and cap, and a running turn.

```quint
type Actor = Owner | Teammate | VibeCloud
type Way = OnMyMachine | InMyCloudBox | ByKey | Waiting
type Login = SignedOut | OnDevice | InBoxVolume
type Account = FirstA | SecondA | OnlyB
type Consent = NotAsked | Asked | Agreed
type Work = {
  way: Way, account: Account, login: Login, controlPlaneHoldsLogin: bool, hasSecond: bool, consent: Consent,
  usedFirst: int, usedSecond: int, usedOther: int, keySpend: int, keyCap: int, turn: bool
}

pure val initial: Work = {
  way: ByKey, account: FirstA, login: SignedOut, controlPlaneHoldsLogin: false, hasSecond: false, consent: NotAsked,
  usedFirst: 0, usedSecond: 0, usedOther: 0, keySpend: 0, keyCap: 0, turn: false
}
```

### Only I sign in, on my machine or in my cloud box, and only I add a second account of the same vendor

```quint
pure def wayFor(login: Login): Way =
  if (login == OnDevice) OnMyMachine else if (login == InBoxVolume) InMyCloudBox else ByKey

pure def canSignIn(w: Work, by: Actor, home: Login): bool =
  by == Owner and home != SignedOut and w.login == SignedOut and not(w.turn)
pure def signIn(w: Work, by: Actor, home: Login): Work = { ...w, login: home, way: wayFor(home) }

pure def canAddSecondAccount(w: Work, by: Actor): bool = by == Owner and w.login != SignedOut and not(w.hasSecond)
pure def addSecondAccount(w: Work, by: Actor): Work = { ...w, hasSecond: true }
```

### VibeCloud never holds a subscription login

The login is on my device or in my box's volume, and the harness runs
beside it.

```quint
pure def alwaysControlPlaneHoldsNoLogin(w: Work): bool = not(w.controlPlaneHoldsLogin)

pure def alwaysHarnessRunsWhereTheLoginIs(w: Work): bool =
  (w.way == OnMyMachine implies w.login == OnDevice) and (w.way == InMyCloudBox implies w.login == InBoxVolume)
```

### The login goes when I sign out or when its box is deleted, and work falls back to the key

VibeCloud deletes a box's login with the box, or when the member leaves. A
teammate cannot remove it, and nobody removes it under a running turn.

```quint
pure def canRemoveLogin(w: Work, by: Actor): bool = by != Teammate and w.login != SignedOut and not(w.turn)
pure def removeLogin(w: Work, by: Actor): Work = { ...w, login: SignedOut, way: ByKey, consent: NotAsked }
```

### Work by a key spends up to a cap that only I set, and never past it

```quint
pure val centsValues = Set(0, 50, 500, 2000)

pure def canSetKeyCap(w: Work, by: Actor, cents: int): bool = by == Owner and cents >= w.keySpend
pure def setKeyCap(w: Work, by: Actor, cents: int): Work = { ...w, keyCap: cents }

pure def canStartKeyTurn(w: Work, by: Actor, cents: int): bool =
  by == Owner and w.way == ByKey and not(w.turn) and cents > 0 and w.keySpend + cents <= w.keyCap
pure def startKeyTurn(w: Work, by: Actor, cents: int): Work = { ...w, turn: true, keySpend: w.keySpend + cents }

pure def alwaysKeySpendIsWithinItsCap(w: Work): bool = 0 <= w.keySpend and w.keySpend <= w.keyCap
```

### I can work in my cloud box on my subscription, or by my key

```quint
pure def sometimesWorkingInMyCloudBox(w: Work): bool = w.way == InMyCloudBox and w.turn
pure def sometimesWorkingByMyKey(w: Work): bool = w.way == ByKey and w.turn and w.keySpend > 0
```

## Story: See my limits

> As a builder, I want to see how much of each vendor's window I have used,
> so that a limit never surprises me.

### Each account shows the percent of its window that is used, from 0 to 100

```quint
pure val windowFull = 100
pure val percentValues = Set(1, 40, 60, 100)

pure def usedOf(account: Account, w: Work): int =
  if (account == FirstA) w.usedFirst else if (account == SecondA) w.usedSecond else w.usedOther

pure def alwaysEachWindowIsWithinItsBounds(w: Work): bool =
  0 <= w.usedFirst and w.usedFirst <= windowFull and 0 <= w.usedSecond and w.usedSecond <= windowFull and
  0 <= w.usedOther and w.usedOther <= windowFull
```

### Only its owner starts a turn on an account, and only while its window has room

An account is never used for a teammate's work, and VibeCloud starts no
turn of its own. The owner's work can fill a window to its limit.

```quint
pure def atMost(a: int, b: int): int = if (a < b) a else b
pure def onSubscription(w: Work): bool = w.way == OnMyMachine or w.way == InMyCloudBox
pure def atLimit(w: Work): bool = usedOf(w.account, w) >= windowFull

pure def canStartTurn(w: Work, by: Actor, percent: int): bool =
  by == Owner and onSubscription(w) and not(w.turn) and percent > 0 and not(atLimit(w))
pure def startTurn(w: Work, by: Actor, percent: int): Work =
  val total = atMost(usedOf(w.account, w) + percent, windowFull)
  if (w.account == FirstA) { ...w, turn: true, usedFirst: total }
  else if (w.account == SecondA) { ...w, turn: true, usedSecond: total }
  else { ...w, turn: true, usedOther: total }

pure def canEndTurn(w: Work): bool = w.turn
pure def endTurn(w: Work): Work = { ...w, turn: false }

pure def sometimesAtALimit(w: Work): bool = onSubscription(w) and atLimit(w)
```

### VibeCloud never sends a prompt to hold or start a window

```quint
pure def stepOnlyMyTurnsAddUsage(before: Work, via: str, after: Work): bool =
  (after.keySpend > before.keySpend implies via == "startKeyTurn") and
  (via == "startTurn" or (after.usedFirst <= before.usedFirst and after.usedSecond <= before.usedSecond and
    after.usedOther <= before.usedOther))
```

### A reset empties the window

A reset of the first account's window also withdraws an open question about
the second account: the limit it was asked for is gone.

```quint
pure def canResetWindow(w: Work, account: Account): bool = usedOf(account, w) > 0
pure def resetWindow(w: Work, account: Account): Work =
  if (account == FirstA) { ...w, usedFirst: 0, consent: NotAsked }
  else if (account == SecondA) { ...w, usedSecond: 0 }
  else { ...w, usedOther: 0 }
```

## Story: Keep working when a limit hits

> As a builder, I want new work to go where I said when a limit hits, and
> never to another of my accounts without asking me, so that I keep working
> and stay inside each vendor's terms.

### At a limit new work goes to another vendor with room, then to the key up to its cap, then waits for the reset

The other vendor's account is never my second account with the same vendor.
Work at a limit does not stay there: it is always sent on.

```quint
type Vendor = VendorA | VendorB
pure def vendorOf(account: Account): Vendor = if (account == OnlyB) VendorB else VendorA
pure def other(account: Account): Account = if (account == OnlyB) FirstA else OnlyB
pure def otherHasRoom(w: Work): bool = usedOf(other(w.account), w) < windowFull
pure def keyHasRoom(w: Work): bool = w.keySpend < w.keyCap
pure def fallback(w: Work): Way = if (keyHasRoom(w)) ByKey else Waiting

pure def canReroute(w: Work): bool =
  w.login != SignedOut and not(w.turn) and atLimit(w) and (otherHasRoom(w) or w.way != fallback(w))
pure def reroute(w: Work): Work =
  if (otherHasRoom(w)) { ...w, account: other(w.account), way: wayFor(w.login), consent: NotAsked }
  else { ...w, way: fallback(w) }

pure def lawTheOtherAccountIsAnotherVendors(account: Account): bool =
  vendorOf(other(account)) != vendorOf(account) and other(account) != SecondA

pure def leadsToSentOnFromALimit(w: Work, later: Work): bool =
  (onSubscription(w) and atLimit(w) and not(w.turn)) implies
    not(onSubscription(later) and atLimit(later) and not(later.turn))
pure val fair_reroute = "weak"
```

### Work waits only when no other vendor and no key has room

Waiting work is signed in and has no turn running.

```quint
pure def stepWaitsOnlyWhenNothingHasRoom(before: Work, after: Work): bool =
  (after.way == Waiting and before.way != Waiting) implies
    (atLimit(after) and not(otherHasRoom(after)) and not(keyHasRoom(after)))

pure def alwaysWaitingWorkIsSignedInAndIdle(w: Work): bool =
  w.way == Waiting implies (w.login != SignedOut and not(w.turn))
```

### A running turn is never moved

```quint
pure def stepRunningTurnIsNotMoved(before: Work, after: Work): bool =
  before.turn implies (after.way == before.way and after.account == before.account and after.login == before.login)
```

### Moving to my second account of the same vendor asks first, and each move uses up one yes

Only I answer. The question is open only while my first account is at its
limit and my second has room.

```quint
pure def canAskForSecond(w: Work): bool =
  w.hasSecond and w.login != SignedOut and w.account == FirstA and atLimit(w) and
  w.usedSecond < windowFull and w.consent == NotAsked
pure def askForSecond(w: Work): Work = { ...w, consent: Asked }

pure def canAnswer(w: Work, by: Actor): bool = by == Owner and w.consent == Asked
pure def answer(w: Work, by: Actor, yes: bool): Work = { ...w, consent: if (yes) Agreed else NotAsked }

pure def canMoveToSecond(w: Work): bool = w.consent == Agreed and not(w.turn)
pure def moveToSecond(w: Work): Work = { ...w, account: SecondA, way: wayFor(w.login), consent: NotAsked }

pure def stepSecondAccountOnlyAfterAYes(before: Work, after: Work): bool =
  (after.account == SecondA and before.account != SecondA) implies
    (before.consent == Agreed and after.consent == NotAsked)

pure def alwaysQuestionIsOpenOnlyAtTheLimit(w: Work): bool =
  w.consent != NotAsked implies (w.hasSecond and w.login != SignedOut and w.account == FirstA and
    w.usedFirst >= windowFull and w.usedSecond < windowFull)
```

### Waiting work resumes on my subscription once its window has room, and not before

Work that fell back to the key goes back to the subscription the same way.

```quint
pure def canResume(w: Work): bool =
  (w.way == Waiting or (w.way == ByKey and w.login != SignedOut)) and not(w.turn) and not(atLimit(w))
pure def resume(w: Work): Work = { ...w, way: wayFor(w.login) }

pure def stepWaitingEndsOnlyWithRoom(before: Work, after: Work): bool =
  (before.way == Waiting and onSubscription(after)) implies not(atLimit(after))

pure def leadsToWaitingWorkResumes(w: Work, later: Work): bool =
  (w.way == Waiting and not(atLimit(w))) implies later.way != Waiting

pure val fair_resume = "weak"
pure val eval_witness_canResume = (
  ("signIn", Owner, OnDevice), ("startTurn", Owner, 100), ("endTurn", Owner), ("reroute", VibeCloud),
  ("startTurn", Owner, 100), ("endTurn", Owner), ("reroute", VibeCloud),
  ("resetWindow", OnlyB, VibeCloud), ("resume", VibeCloud))
```

### Work can move to the other vendor, fall back to the key, wait, or move to my second account

```quint
pure def sometimesOnTheOtherVendor(w: Work): bool = w.account == OnlyB and onSubscription(w)
pure def sometimesOnTheKeyAtALimit(w: Work): bool = w.way == ByKey and w.login != SignedOut and atLimit(w)
pure def sometimesWaitingForTheReset(w: Work): bool = w.way == Waiting
pure def sometimesOnMySecondAccount(w: Work): bool = w.account == SecondA and w.turn

pure val eval_witness_sometimesOnTheKeyAtALimit = (
  ("setKeyCap", Owner, 500), ("signIn", Owner, InBoxVolume), ("startTurn", Owner, 100), ("endTurn", Owner),
  ("reroute", VibeCloud), ("startTurn", Owner, 100), ("endTurn", Owner), ("reroute", VibeCloud))
pure val eval_witness_sometimesWaitingForTheReset = (
  ("signIn", Owner, OnDevice), ("startTurn", Owner, 100), ("endTurn", Owner), ("reroute", VibeCloud),
  ("startTurn", Owner, 100), ("endTurn", Owner), ("reroute", VibeCloud))
pure val eval_witness_sometimesOnMySecondAccount = (
  ("signIn", Owner, OnDevice), ("addSecondAccount", Owner), ("startTurn", Owner, 100), ("endTurn", Owner),
  ("askForSecond", VibeCloud), ("answer", Owner, true), ("moveToSecond", VibeCloud), ("startTurn", Owner, 40))
```
