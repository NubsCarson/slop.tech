# Handoff

One thread's work, and the one harness that drives it: the agent the person
already uses, on their machine or in their cloud box. Turns, commits and
uncommitted changes are counted, not kept. Why:
[PRD, Connect your agent](../product/prd.md#connect-your-agent) and
[PRD, Start local, continue in the cloud](../product/prd.md#start-local-continue-in-the-cloud).

## Story: Connect the agent I already use

> As a builder, I want to connect the agent I already pay for with one
> command and a short code, so that I build on VibeCloud from where I
> already work and my vendor login never leaves its harness.

### A thread's work is signed out, showing a code or signed in, and is driven by nobody, my machine or the cloud

It also knows where the person has signed a harness in to its vendor, how
many commits its branch has, how many changes are uncommitted, how many
entries its history has and how often it was handed off. The person and the
two harnesses act on it.

```quint
type Access = SignedOut | CodeShown | SignedIn
type Driver = Nobody | Local | Cloud
type Actor = Person | LocalHarness | CloudHarness
type Work = {
  access: Access, driver: Driver, localLogin: bool, cloudLogin: bool,
  commits: int, uncommitted: int, entries: int, handoffs: int
}

pure val initial: Work = {
  access: SignedOut, driver: Nobody, localLogin: false, cloudLogin: false,
  commits: 0, uncommitted: 0, entries: 0, handoffs: 0
}
```

### Sign-in from a terminal shows a device code, and only the person confirms it

```quint
pure def canRequestCode(w: Work): bool = w.access == SignedOut
pure def requestCode(w: Work): Work = { ...w, access: CodeShown }

pure def canConfirmCode(w: Work, by: Actor): bool = w.access == CodeShown and by == Person
pure def confirmCode(w: Work, by: Actor): Work = { ...w, access: SignedIn }
```

### A code that is not confirmed expires and signs nobody in

```quint
pure def canExpireCode(w: Work): bool = w.access == CodeShown
pure def expireCode(w: Work): Work = { ...w, access: SignedOut }
```

### Nothing happens to a thread before sign-in

```quint
pure def alwaysNothingBeforeSignIn(w: Work): bool =
  w.access != SignedIn implies
    (w.driver == Nobody and not(w.localLogin) and not(w.cloudLogin) and
     w.commits == 0 and w.uncommitted == 0 and w.entries == 0 and w.handoffs == 0)
```

### Nothing that happens to a thread signs its owner out

```quint
pure def stepSignInStays(before: Work, after: Work): bool =
  before.access == SignedIn implies after.access == SignedIn
```

### Only the person signs a harness in to its vendor, on their machine or in their cloud box

VibeCloud holds no login: it only knows where one is.

```quint
pure def signedInAt(place: Driver, w: Work): bool =
  (place == Local and w.localLogin) or (place == Cloud and w.cloudLogin)

pure def canSignInVendor(w: Work, place: Driver, by: Actor): bool =
  w.access == SignedIn and by == Person and place != Nobody
pure def signInVendor(w: Work, place: Driver, by: Actor): Work =
  if (place == Local) { ...w, localLogin: true } else { ...w, cloudLogin: true }
```

### The person puts a signed-in harness in charge of a thread that nobody drives

```quint
pure def canStartDriving(w: Work, place: Driver, by: Actor): bool =
  w.access == SignedIn and by == Person and w.driver == Nobody and signedInAt(place, w)
pure def startDriving(w: Work, place: Driver, by: Actor): Work = { ...w, driver: place }
```

### The agent on my machine can drive a thread

```quint
pure def sometimesMyAgentDrives(w: Work): bool = w.driver == Local

pure val eval_witness_sometimesMyAgentDrives =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("startDriving", Local, Person))
```

## Story: Start on my machine, continue in the browser

> As a builder, I want to hand a thread from the harness on my machine to
> one in the cloud and back, with its branch, its uncommitted changes and a
> note of what was being done, so that closing my laptop never stops the
> work and my logins stay where I signed in.

### Only the thread's one driver takes a turn or commits

A turn adds an entry to the history and may leave changes uncommitted.

```quint
pure def seatOf(who: Actor): Driver =
  if (who == LocalHarness) Local else if (who == CloudHarness) Cloud else Nobody

pure def canTakeTurn(w: Work, edits: int, by: Actor): bool =
  w.driver != Nobody and seatOf(by) == w.driver and edits >= 0
pure def takeTurn(w: Work, edits: int, by: Actor): Work =
  { ...w, uncommitted: w.uncommitted + edits, entries: w.entries + 1 }

pure def canCommitChanges(w: Work, by: Actor): bool =
  w.driver != Nobody and seatOf(by) == w.driver and w.uncommitted > 0
pure def commitChanges(w: Work, by: Actor): Work =
  { ...w, commits: w.commits + 1, uncommitted: 0 }
```

### The person hands a thread to the other place, where they have already signed in

The handoff is one more entry in the history: the note of what was being
done.

```quint
pure def canHandOff(w: Work, target: Driver, by: Actor): bool =
  by == Person and w.driver != Nobody and target != w.driver and signedInAt(target, w)
pure def handOff(w: Work, target: Driver, by: Actor): Work =
  { ...w, driver: target, entries: w.entries + 1, handoffs: w.handoffs + 1 }
```

### A handoff carries the branch, the uncommitted changes and a note, and never a login

```quint
pure def stepHandoffCarriesWorkNotLogins(before: Work, after: Work): bool =
  (before.driver != Nobody and after.driver != before.driver) implies
    (after.commits == before.commits and after.uncommitted == before.uncommitted and
     after.entries == before.entries + 1 and
     after.localLogin == before.localLogin and after.cloudLogin == before.cloudLogin)
```

### A thread has one history, which only grows, whoever drives it

```quint
pure def stepHistoryOnlyGrows(before: Work, after: Work): bool =
  after.entries >= before.entries and after.commits >= before.commits and
  after.handoffs >= before.handoffs

pure def alwaysCountsAreNotNegative(w: Work): bool =
  w.commits >= 0 and w.uncommitted >= 0 and w.entries >= 0 and w.handoffs >= 0
```

### The driver is a harness the person signed in where it runs

```quint
pure def alwaysDriverIsSignedIn(w: Work): bool =
  w.driver == Nobody or signedInAt(w.driver, w)
```

### A thread that has a driver is never left without one

```quint
pure def stepDriverIsNeverLost(before: Work, after: Work): bool =
  before.driver != Nobody implies after.driver != Nobody
```

### Work started on my machine continues in the cloud with its uncommitted changes

```quint
pure def sometimesContinuedInTheCloud(w: Work): bool =
  w.driver == Cloud and w.handoffs > 0 and w.uncommitted > 0

pure val eval_witness_sometimesContinuedInTheCloud =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("signInVendor", Cloud, Person), ("startDriving", Local, Person),
   ("takeTurn", 2, LocalHarness), ("handOff", Cloud, Person))
```

### Changes made on my machine can be committed from the cloud

```quint
pure def sometimesCommittedInTheCloud(w: Work): bool =
  w.driver == Cloud and w.handoffs > 0 and w.commits > 0

pure val eval_witness_sometimesCommittedInTheCloud =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("signInVendor", Cloud, Person), ("startDriving", Local, Person),
   ("takeTurn", 2, LocalHarness), ("handOff", Cloud, Person), ("commitChanges", CloudHarness))
```
