# Handoff

One thread's work, and the one harness that drives it: the agent the person
already uses, on their machine, in their cloud box or in its vendor's own
cloud. Turns, commits, changes and heavy commands are counted, not kept. Why:
[PRD, Connect your agent](../product/prd.md#connect-your-agent) and
[PRD, Start local, continue in the cloud](../product/prd.md#start-local-continue-in-the-cloud).

## Story: Connect the agent I already use

> As a builder, I want to connect the agent I already pay for with one
> command and a short code, so that I build on VibeCloud from where I
> already work and my vendor login never leaves its harness.

### A thread's work is signed out, showing a code or signed in, and is driven by nobody, my machine or the cloud

It also knows where the person has signed a harness in to its vendor,
whether that vendor has its own handoff to its own cloud and whether the
cloud that drives is the vendor's. It counts its commits, its uncommitted
changes and how many of those the driver was handed, the cloud's commits of
changes handed from my machine, its history's entries, its handoffs, and the
heavy commands run in the project's container, with how many my machine asked
for. The person, the two harnesses and VibeCloud act on it.

```quint
type Access = SignedOut | CodeShown | SignedIn
type Driver = Nobody | Local | Cloud
type Actor = Person | LocalHarness | CloudHarness | VibeCloud
type Work = {
  access: Access, driver: Driver, localLogin: bool, cloudLogin: bool, vendorHandsOff: bool,
  vendorCloud: bool, commits: int, uncommitted: int, carried: int, carriedCommits: int,
  entries: int, handoffs: int, containerRuns: int, machineRuns: int
}

pure val initial: Work = {
  access: SignedOut, driver: Nobody, localLogin: false, cloudLogin: false, vendorHandsOff: false,
  vendorCloud: false, commits: 0, uncommitted: 0, carried: 0, carriedCommits: 0,
  entries: 0, handoffs: 0, containerRuns: 0, machineRuns: 0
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
     w.commits == 0 and w.uncommitted == 0 and w.entries == 0 and w.handoffs == 0 and
     w.containerRuns == 0)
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

It takes up the work the thread has; nothing was handed to it.

```quint
pure def canStartDriving(w: Work, place: Driver, by: Actor): bool =
  w.access == SignedIn and by == Person and w.driver == Nobody and signedInAt(place, w)
pure def startDriving(w: Work, place: Driver, by: Actor): Work = { ...w, driver: place, carried: 0 }
```

### A login goes when the person signs out or VibeCloud deletes the cloud box, and a thread it was driving waits for a driver

The person removes either login. VibeCloud removes only the cloud box's, with
the box or when the member leaves, and neither harness removes one. What the
harness on my machine said of its vendor goes with its login. A thread in the
vendor's own cloud runs on neither login and stays there.

```quint
pure def canRemoveVendorLogin(w: Work, place: Driver, by: Actor): bool =
  signedInAt(place, w) and (by == Person or (by == VibeCloud and place == Cloud))
pure def removeVendorLogin(w: Work, place: Driver, by: Actor): Work =
  val left = if (w.driver == place and not(w.vendorCloud)) Nobody else w.driver
  if (place == Local) { ...w, localLogin: false, vendorHandsOff: false, driver: left }
  else { ...w, cloudLogin: false, driver: left }
```

### The agent on my machine can drive a thread

```quint
pure def sometimesMyAgentDrives(w: Work): bool = w.driver == Local

pure val eval_witness_sometimesMyAgentDrives =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("startDriving", Local, Person))
```

### A heavy command the driving agent asks for runs in the project's container, wherever the agent is

An install, a check, a build, a test run or a dev server. Only the harness
that drives the thread asks, and each is one more run of the container, also
when my machine asked for it: a laptop is never the limit.

```quint
pure def seatOf(who: Actor): Driver =
  if (who == LocalHarness) Local else if (who == CloudHarness) Cloud else Nobody

pure def canRunHeavyCommand(w: Work, by: Actor): bool = w.driver != Nobody and seatOf(by) == w.driver
pure def runHeavyCommand(w: Work, by: Actor): Work =
  { ...w, containerRuns: w.containerRuns + 1,
    machineRuns: if (w.driver == Local) w.machineRuns + 1 else w.machineRuns }

pure def stepHeavyRunsInTheContainer(before: Work, via: str, after: Work): bool =
  via == "runHeavyCommand" implies
    (after.containerRuns == before.containerRuns + 1 and
     after.machineRuns == before.machineRuns + (if (before.driver == Local) 1 else 0))

pure def alwaysMachineRunsAreContainerRuns(w: Work): bool =
  0 <= w.machineRuns and w.machineRuns <= w.containerRuns

pure def sometimesHeavyFromMyMachine(w: Work): bool = w.machineRuns > 0

pure val eval_witness_sometimesHeavyFromMyMachine =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("startDriving", Local, Person), ("runHeavyCommand", LocalHarness))
```

## Story: Start on my machine, continue in the browser

> As a builder, I want to hand a thread from the harness on my machine to
> one in the cloud and back, with its branch, its uncommitted changes and a
> note of what was being done, so that closing my laptop never stops the
> work and my logins stay where I signed in.

### Only the thread's one driver takes a turn or commits

A turn adds an entry to the history and may leave changes uncommitted, never
a negative number of them. A commit needs something uncommitted and leaves
nothing uncommitted; it adds a commit to the branch, not an entry to the
history. A commit in the cloud of changes handed from my machine is counted.

```quint
pure def canTakeTurn(w: Work, edits: int, by: Actor): bool =
  w.driver != Nobody and seatOf(by) == w.driver and edits >= 0
pure def takeTurn(w: Work, edits: int, by: Actor): Work =
  { ...w, uncommitted: w.uncommitted + edits, entries: w.entries + 1 }

pure def canCommitChanges(w: Work, by: Actor): bool =
  w.driver != Nobody and seatOf(by) == w.driver and w.uncommitted > 0
pure def commitChanges(w: Work, by: Actor): Work =
  val fromMachine = if (w.driver == Cloud and w.carried > 0) 1 else 0
  { ...w, commits: w.commits + 1, uncommitted: 0, carried: 0, carriedCommits: w.carriedCommits + fromMachine }
```

### The harness on my machine, while signed in, says when its vendor has its own handoff to its own cloud

```quint
pure def canOfferVendorHandoff(w: Work, by: Actor): bool =
  by == LocalHarness and w.localLogin and not(w.vendorHandsOff)
pure def offerVendorHandoff(w: Work, by: Actor): Work = { ...w, vendorHandsOff: true }

pure def alwaysOfferNeedsMachineLogin(w: Work): bool = w.vendorHandsOff implies w.localLogin
```

### The person hands a thread to the other place, where they have already signed in or where the vendor's own handoff takes it

The handoff is one more entry in the history: the note of what was being
done. The new driver is handed every uncommitted change. A vendor's own
handoff goes from my machine to its cloud and needs no login in my cloud box.

```quint
pure def vendorTakes(target: Driver, w: Work): bool =
  w.driver == Local and target == Cloud and w.vendorHandsOff

pure def canHandOff(w: Work, target: Driver, by: Actor): bool =
  by == Person and w.driver != Nobody and target != w.driver and
  (signedInAt(target, w) or vendorTakes(target, w))
pure def handOff(w: Work, target: Driver, by: Actor): Work =
  { ...w, driver: target, vendorCloud: vendorTakes(target, w), carried: w.uncommitted,
    entries: w.entries + 1, handoffs: w.handoffs + 1 }
```

### Where the vendor has its own handoff to its own cloud, a handoff from my machine to the cloud is the vendor's, and no other is

VibeCloud starts the vendor's handoff whenever there is one, even when the
person is also signed in in their cloud box. Only a thread the cloud drives
is in a vendor's cloud, and it can be there with no login in my cloud box.

```quint
pure def stepVendorsOwnHandoffIsUsed(before: Work, after: Work): bool =
  ((before.driver == Local and after.driver == Cloud) implies
    after.vendorCloud == before.vendorHandsOff) and
  ((after.vendorCloud and not(before.vendorCloud)) implies
    (before.driver == Local and before.vendorHandsOff))

pure def alwaysOnlyTheCloudIsTheVendors(w: Work): bool = w.vendorCloud implies w.driver == Cloud

pure def sometimesInTheVendorsCloud(w: Work): bool = w.vendorCloud and not(w.cloudLogin)

pure val eval_witness_sometimesInTheVendorsCloud =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("offerVendorHandoff", LocalHarness), ("startDriving", Local, Person), ("handOff", Cloud, Person))
```

### A handoff carries the branch, the uncommitted changes and a note, and never a login

A handoff is the driver changing from one place to the other.

```quint
pure def stepHandoffCarriesWorkNotLogins(before: Work, after: Work): bool =
  (before.driver != Nobody and after.driver != Nobody and after.driver != before.driver) implies
    (after.commits == before.commits and after.uncommitted == before.uncommitted and
     after.carried == before.uncommitted and after.entries == before.entries + 1 and
     after.localLogin == before.localLogin and after.cloudLogin == before.cloudLogin)
```

### A thread has one history, which only grows, whoever drives it

Its entries, commits and handoffs are never taken back, and no count is
ever negative. What the driver was handed is part of what is uncommitted, and
the cloud's commits of changes handed from my machine are among the commits.

```quint
pure def stepHistoryOnlyGrows(before: Work, after: Work): bool =
  after.entries >= before.entries and after.commits >= before.commits and
  after.handoffs >= before.handoffs and after.carriedCommits >= before.carriedCommits

pure def alwaysCountsAreNotNegative(w: Work): bool =
  w.commits >= 0 and w.uncommitted >= 0 and w.entries >= 0 and w.handoffs >= 0 and
  0 <= w.carried and w.carried <= w.uncommitted and
  0 <= w.carriedCommits and w.carriedCommits <= w.commits
```

### The driver is a harness the person signed in where it runs, or one in the vendor's own cloud

```quint
pure def alwaysDriverIsSignedIn(w: Work): bool =
  w.driver == Nobody or signedInAt(w.driver, w) or w.vendorCloud
```

### A thread that has a driver is left without one only when the login it runs on goes

No turn, commit, command or handoff leaves it without one. When the login
goes, the thread keeps its branch, its uncommitted changes and its history
until the person puts a signed-in harness in charge again.

```quint
pure def stepDriverGoesOnlyWithItsLogin(before: Work, after: Work): bool =
  (before.driver != Nobody and after.driver == Nobody) implies
    (signedInAt(before.driver, before) and not(signedInAt(before.driver, after)) and
     after.commits == before.commits and after.uncommitted == before.uncommitted and
     after.entries == before.entries)

pure def sometimesWaitingWithItsWork(w: Work): bool = w.driver == Nobody and w.uncommitted > 0

pure val eval_witness_sometimesWaitingWithItsWork =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("startDriving", Local, Person), ("takeTurn", 2, LocalHarness), ("removeVendorLogin", Local, Person))
```

### Work started on my machine continues in the cloud with its uncommitted changes

```quint
pure def sometimesContinuedInTheCloud(w: Work): bool = w.driver == Cloud and w.carried > 0

pure val eval_witness_sometimesContinuedInTheCloud =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("signInVendor", Cloud, Person), ("startDriving", Local, Person),
   ("takeTurn", 2, LocalHarness), ("handOff", Cloud, Person))
```

### Changes made on my machine can be committed from the cloud

```quint
pure def sometimesCommittedInTheCloud(w: Work): bool = w.carriedCommits > 0

pure val eval_witness_sometimesCommittedInTheCloud =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("signInVendor", Cloud, Person), ("startDriving", Local, Person),
   ("takeTurn", 2, LocalHarness), ("handOff", Cloud, Person), ("commitChanges", CloudHarness))
```

### Work continued in the cloud comes back to my machine with its uncommitted changes

```quint
pure def sometimesBackOnMyMachine(w: Work): bool = w.driver == Local and w.carried > 0 and w.handoffs >= 2

pure val eval_witness_sometimesBackOnMyMachine =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("signInVendor", Cloud, Person), ("startDriving", Local, Person),
   ("takeTurn", 2, LocalHarness), ("handOff", Cloud, Person), ("handOff", Local, Person))
```
