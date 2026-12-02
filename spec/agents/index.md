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

The record also holds the account new work uses, where my login with each
vendor lives, my second account with the first vendor and the question about
moving to it, the order I set, what VibeCloud offers under each vendor's
terms, each window's percent used, the key's spend and cap, and a running turn.

```quint
type Actor = Owner | Teammate | VibeCloud
type Way = OnMyMachine | InMyCloudBox | ByKey | Waiting
type Login = SignedOut | OnDevice | InBoxVolume
type Vendor = VendorA | VendorB
type Account = FirstA | SecondA | OnlyB
type Consent = NotAsked | Asked | Agreed | Declined
type Order = VendorFirst | KeyFirst
type Work = { way: Way, account: Account, loginA: Login, loginB: Login, hasSecond: bool, consent: Consent,
  order: Order, boxA: bool, boxB: bool, rotation: bool, usedFirst: int, usedSecond: int, usedOther: int,
  keySpend: int, keyCap: int, turn: bool }
pure val initial: Work = { way: ByKey, account: FirstA, loginA: SignedOut, loginB: SignedOut, hasSecond: false,
  consent: NotAsked, order: VendorFirst, boxA: false, boxB: false, rotation: false, usedFirst: 0, usedSecond: 0,
  usedOther: 0, keySpend: 0, keyCap: 0, turn: false }
```

### Only I sign in, on my machine or in my cloud box, and only I add a second account of the same vendor

I sign in with each vendor separately, and in a cloud box only where VibeCloud
offers it for that vendor. If the account new work uses is signed out, new work
moves to the vendor I just signed in with. My second account shares my first's login.

```quint
pure def wayFor(login: Login): Way =
  if (login == OnDevice) OnMyMachine else if (login == InBoxVolume) InMyCloudBox else ByKey
pure def vendorOf(account: Account): Vendor = if (account == OnlyB) VendorB else VendorA
pure def loginOf(vendor: Vendor, w: Work): Login = if (vendor == VendorB) w.loginB else w.loginA
pure def boxOffered(vendor: Vendor, w: Work): bool = if (vendor == VendorB) w.boxB else w.boxA
pure def wayOn(account: Account, w: Work): Way = wayFor(loginOf(vendorOf(account), w))
pure def signedIn(account: Account, w: Work): bool =
  loginOf(vendorOf(account), w) != SignedOut and (account == SecondA implies w.hasSecond)
pure def canSignIn(w: Work, by: Actor, vendor: Vendor, home: Login): bool =
  by == Owner and home != SignedOut and loginOf(vendor, w) == SignedOut and not(w.turn) and
  (home == InBoxVolume implies boxOffered(vendor, w))
pure def signIn(w: Work, by: Actor, vendor: Vendor, home: Login): Work =
  val signed = if (vendor == VendorB) { ...w, loginB: home } else { ...w, loginA: home }
  if (signedIn(w.account, w)) signed
  else { ...signed, account: if (vendor == VendorB) OnlyB else FirstA, way: wayFor(home) }
pure def canAddSecondAccount(w: Work, by: Actor): bool = by == Owner and w.loginA != SignedOut and not(w.hasSecond)
pure def addSecondAccount(w: Work, by: Actor): Work = { ...w, hasSecond: true }
```

### New work is on an account I am signed in to, or by the key

```quint
pure def alwaysWorkIsOnASignedInAccount(w: Work): bool =
  (w.way != ByKey implies signedIn(w.account, w)) and (w.hasSecond implies w.loginA != SignedOut) and
  (w.account == SecondA implies w.hasSecond)
```

### VibeCloud never holds a subscription login

A login is on my device or in my box's volume: the record has no place for
one that VibeCloud holds. It is never copied or moved from where I signed in,
it only ends, and the harness runs beside it.

```quint
pure def stepALoginIsNeverMoved(before: Work, via: str, after: Work): bool =
  (after.loginA == before.loginA or after.loginA == SignedOut or (before.loginA == SignedOut and via == "signIn")) and
  (after.loginB == before.loginB or after.loginB == SignedOut or (before.loginB == SignedOut and via == "signIn"))
pure def alwaysHarnessRunsWhereTheLoginIs(w: Work): bool =
  (w.way == OnMyMachine or w.way == InMyCloudBox) implies w.way == wayOn(w.account, w)
```

### The login goes when I sign out or when its box is deleted, and work falls back to the key

VibeCloud deletes a box's login with the box, or when the member leaves; a
login on my machine is mine alone to remove. A teammate cannot remove either,
and nobody removes one under a running turn. My second account and any question
about it go with the first vendor's login. Work on the other vendor is not touched.

```quint
pure def canRemoveLogin(w: Work, by: Actor, vendor: Vendor): bool =
  (by == Owner or (by == VibeCloud and loginOf(vendor, w) == InBoxVolume)) and
  loginOf(vendor, w) != SignedOut and not(w.turn)
pure def removeLogin(w: Work, by: Actor, vendor: Vendor): Work =
  val gone = if (vendor == VendorB) { ...w, loginB: SignedOut }
    else { ...w, loginA: SignedOut, hasSecond: false, consent: NotAsked }
  if (vendorOf(w.account) != vendor) gone
  else { ...gone, way: ByKey, account: if (vendor == VendorB) OnlyB else FirstA }
```

### A cloud box holds a vendor's login only while VibeCloud offers it under that vendor's terms

Each vendor has a switch that only VibeCloud turns, off until the vendor permits
it ([PRD, Vendor terms](../product/prd.md#vendor-terms)). Withdrawing one deletes
that vendor's login from my box, as deleting the box would, but not under a running turn.

```quint
pure def canOfferBox(w: Work, by: Actor, vendor: Vendor, offered: bool): bool =
  by == VibeCloud and (offered or loginOf(vendor, w) != InBoxVolume or not(w.turn))
pure def offerBox(w: Work, by: Actor, vendor: Vendor, offered: bool): Work =
  val kept = if (offered or loginOf(vendor, w) != InBoxVolume) w else removeLogin(w, by, vendor)
  if (vendor == VendorB) { ...kept, boxB: offered } else { ...kept, boxA: offered }
pure def alwaysCloudBoxOnlyWhereOffered(w: Work): bool =
  (w.loginA == InBoxVolume implies w.boxA) and (w.loginB == InBoxVolume implies w.boxB) and
  (w.way == InMyCloudBox implies boxOffered(vendorOf(w.account), w))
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

The percent is what the vendor's own harness reports. Where a vendor reports
nothing, the page links to its usage page and this record does not cover it.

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
turn of its own. The owner's work can fill a window to its limit. One turn
runs at a time; it ends on its own, as VibeCloud records, or I stop it.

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
pure def canEndTurn(w: Work, by: Actor): bool = w.turn and by != Teammate
pure def endTurn(w: Work, by: Actor): Work = { ...w, turn: false }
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

Only VibeCloud records a reset, when the vendor's harness reports it. A reset
of the first account's window also withdraws the question about the second
account, whatever its answer: the limit it was asked for is gone.

```quint
pure def canResetWindow(w: Work, by: Actor, account: Account): bool = by == VibeCloud and usedOf(account, w) > 0
pure def resetWindow(w: Work, by: Actor, account: Account): Work =
  if (account == FirstA) { ...w, usedFirst: 0, consent: NotAsked }
  else if (account == SecondA) { ...w, usedSecond: 0 } else { ...w, usedOther: 0 }
```

## Story: Keep working when a limit hits

> As a builder, I want new work to go where I said when a limit hits, and
> never to another of my accounts without asking me, so that I keep working
> and stay inside each vendor's terms.

### I choose the account new work uses, among those I am signed in to that have room

Only I choose, and not under a running turn. My choice settles any question
about my second account.

```quint
pure def canChooseAccount(w: Work, by: Actor, account: Account): bool =
  by == Owner and not(w.turn) and account != w.account and signedIn(account, w) and usedOf(account, w) < windowFull
pure def chooseAccount(w: Work, by: Actor, account: Account): Work =
  { ...w, account: account, way: wayOn(account, w), consent: NotAsked }
```

### At a limit new work follows the order I set: another vendor with room and the key up to its cap, then the reset

Another vendor comes first unless I put the key first; only I set the order.
Another vendor has room only if I am signed in with it, and its account is never
my second with the same vendor. Only VibeCloud sends work on, and work at a
limit never stays anywhere but where my order puts it: last of all, waiting.

```quint
pure def other(account: Account): Account = if (account == OnlyB) FirstA else OnlyB
pure def otherHasRoom(w: Work): bool = signedIn(other(w.account), w) and usedOf(other(w.account), w) < windowFull
pure def keyHasRoom(w: Work): bool = w.keySpend < w.keyCap
pure def toVendor(w: Work): bool = otherHasRoom(w) and not(w.order == KeyFirst and keyHasRoom(w))
pure def fallback(w: Work): Way = if (keyHasRoom(w)) ByKey else Waiting
pure def offRoute(w: Work): bool =
  signedIn(w.account, w) and not(w.turn) and atLimit(w) and (toVendor(w) or w.way != fallback(w))
pure def canSetOrder(w: Work, by: Actor, order: Order): bool = by == Owner and order != w.order
pure def setOrder(w: Work, by: Actor, order: Order): Work = { ...w, order: order }
pure def canReroute(w: Work, by: Actor): bool = by == VibeCloud and offRoute(w)
pure def reroute(w: Work, by: Actor): Work =
  if (toVendor(w)) { ...w, account: other(w.account), way: wayOn(other(w.account), w) } else { ...w, way: fallback(w) }
pure def lawTheOtherAccountIsAnotherVendors(account: Account): bool =
  vendorOf(other(account)) != vendorOf(account) and other(account) != SecondA
pure def leadsToSentOnFromALimit(w: Work, later: Work): bool =
  (onSubscription(w) and atLimit(w) and not(w.turn)) implies
    not(onSubscription(later) and atLimit(later) and not(later.turn))
pure def leadsToWorkAtALimitFollowsMyOrder(w: Work, later: Work): bool = offRoute(w) implies not(offRoute(later))
pure val fair_reroute = "strong"
```

### Work waits only when no other vendor and no key has room

Waiting work is signed in and has no turn running. It stops waiting once
another vendor or the key has room again.

```quint
pure def stepWaitsOnlyWhenNothingHasRoom(before: Work, after: Work): bool =
  (after.way == Waiting and before.way != Waiting) implies
    (atLimit(after) and not(otherHasRoom(after)) and not(keyHasRoom(after)))
pure def alwaysWaitingWorkIsSignedInAndIdle(w: Work): bool =
  w.way == Waiting implies (signedIn(w.account, w) and not(w.turn))
pure def leadsToWaitingEndsWhenAnythingHasRoom(w: Work, later: Work): bool =
  (w.way == Waiting and (otherHasRoom(w) or keyHasRoom(w))) implies later.way != Waiting
```

### A running turn is never moved

```quint
pure def stepRunningTurnIsNotMoved(before: Work, after: Work): bool =
  before.turn implies (after.way == before.way and after.account == before.account and
    after.loginA == before.loginA and after.loginB == before.loginB)
```

### Moving to my second account of the same vendor asks first, and each move uses up one yes

Only VibeCloud asks and moves, only I answer, and only while VibeCloud's switch
for the vendor's terms is on. It asks, and later moves, only while new work is
at a limit, whichever account it last used; the question stays open only while
my first account is at its limit and my second has room. A no stands until the
first window resets or I choose an account. An account I choose myself needs no
question, and VibeCloud never moves work from my second account back to my first.

```quint
pure def canOfferRotation(w: Work, by: Actor, offered: bool): bool = by == VibeCloud and offered != w.rotation
pure def offerRotation(w: Work, by: Actor, offered: bool): Work = { ...w, rotation: offered, consent: NotAsked }
pure def canAskForSecond(w: Work, by: Actor): bool =
  by == VibeCloud and w.rotation and w.hasSecond and w.account != SecondA and atLimit(w) and
  w.usedFirst >= windowFull and w.usedSecond < windowFull and w.consent == NotAsked
pure def askForSecond(w: Work, by: Actor): Work = { ...w, consent: Asked }
pure def canAnswer(w: Work, by: Actor): bool = by == Owner and w.consent == Asked
pure def answer(w: Work, by: Actor, yes: bool): Work = { ...w, consent: if (yes) Agreed else Declined }
pure def canMoveToSecond(w: Work, by: Actor): bool =
  by == VibeCloud and w.consent == Agreed and not(w.turn) and atLimit(w)
pure def moveToSecond(w: Work, by: Actor): Work = { ...w, account: SecondA, way: wayFor(w.loginA), consent: NotAsked }
pure def stepSecondAccountOnlyAfterAYes(before: Work, via: str, after: Work): bool =
  via == "chooseAccount" or (
    ((after.account == SecondA and before.account != SecondA) implies
      (before.consent == Agreed and after.consent == NotAsked)) and
    ((before.account == SecondA and after.account == FirstA) implies after.loginA == SignedOut))
pure def alwaysQuestionIsOpenOnlyAtTheLimit(w: Work): bool =
  w.consent != NotAsked implies (w.rotation and w.hasSecond and w.account != SecondA and
    w.usedFirst >= windowFull and w.usedSecond < windowFull)
```

### Waiting work resumes on my subscription once its window has room, and not before

Signed-in work that fell back to the key goes back to the subscription the
same way. Only VibeCloud resumes it.

```quint
pure def offSubscription(w: Work): bool = (w.way == Waiting or w.way == ByKey) and signedIn(w.account, w)
pure def canResume(w: Work, by: Actor): bool =
  by == VibeCloud and offSubscription(w) and not(w.turn) and not(atLimit(w))
pure def resume(w: Work, by: Actor): Work = { ...w, way: wayOn(w.account, w) }
pure def stepWaitingEndsOnlyWithRoom(before: Work, after: Work): bool =
  (offSubscription(before) and onSubscription(after)) implies not(atLimit(after))
pure def leadsToWaitingWorkResumes(w: Work, later: Work): bool =
  (w.way == Waiting and not(atLimit(w))) implies later.way != Waiting
pure def leadsToKeyWorkGoesBack(w: Work, later: Work): bool =
  (w.way == ByKey and signedIn(w.account, w) and not(w.turn) and not(atLimit(w))) implies
    not(later.way == ByKey and signedIn(later.account, later) and not(later.turn))
pure val fair_resume = "weak"
```

### Work can move to the other vendor, fall back to the key, wait, or move to my second account

With one vendor only, work at a limit goes to the key or waits. My second
account is reached after both vendors' first accounts filled. With the key
first, work goes by the key while another vendor has room. A no can stand.

```quint
pure def sometimesOnTheOtherVendor(w: Work): bool = w.account == OnlyB and onSubscription(w)
pure def sometimesOnTheKeyAtALimit(w: Work): bool =
  w.way == ByKey and w.loginA != SignedOut and w.loginB == SignedOut and atLimit(w)
pure def sometimesWaitingForTheReset(w: Work): bool = w.way == Waiting and w.loginB == SignedOut
pure def sometimesOnMySecondAccount(w: Work): bool =
  w.account == SecondA and w.turn and w.usedFirst >= windowFull and w.usedOther >= windowFull
pure def sometimesByTheKeyFirst(w: Work): bool = w.order == KeyFirst and w.way == ByKey and w.turn and otherHasRoom(w)
pure def sometimesANoStands(w: Work): bool = w.consent == Declined
pure val eval_witness_sometimesOnMySecondAccount = (
  ("offerRotation", VibeCloud, true), ("signIn", Owner, VendorA, OnDevice), ("signIn", Owner, VendorB, OnDevice),
  ("addSecondAccount", Owner), ("startTurn", Owner, 100), ("endTurn", VibeCloud), ("reroute", VibeCloud),
  ("startTurn", Owner, 100), ("endTurn", VibeCloud), ("reroute", VibeCloud), ("askForSecond", VibeCloud),
  ("answer", Owner, true), ("moveToSecond", VibeCloud), ("startTurn", Owner, 40))
```
