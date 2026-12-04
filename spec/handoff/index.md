# Handoff

One thread's work, and the one harness that drives it: the agent the person
already uses, on their computer, in their cloud box, on their key in the cloud
or in its vendor's own cloud. Turns, commits, changes and heavy commands are
counted, not kept. Why:
[PRD, Connect your agent](../product/prd.md#connect-your-agent) and
[PRD, Start local, continue in the cloud](../product/prd.md#start-local-continue-in-the-cloud).

## Story: Connect the agent I already use

> As a builder, I want to connect the agent I already pay for with one
> command and a short code, so that I build on VibeCloud from where I
> already work and my vendor login never leaves its harness.

### The person's terminal is signed out, showing a code or signed in, and a thread is driven by nobody, my computer or the cloud

It also knows where the person has signed a harness in to its vendor,
whether VibeCloud offers a cloud box for that vendor, whether the person has
a key for work in the cloud, whether that vendor has its own handoff to its
own cloud, whether the cloud that drives is the vendor's, whether the
computer that drives has gone quiet and whether the project is paused. It counts its commits, its uncommitted
changes and how many of those the driver was handed, its history's entries,
its handoffs, the heavy commands run in the project's container, with how
many my computer asked for, and what the person's agent asked VibeCloud for,
with how many of those asks opened the browser instead and how many the
person's role could not make. The person, the two harnesses and VibeCloud act
on it. The person is a member who may build in the project (an Owner, an
Admin or a Developer,
[Identity](../identity/index.md#each-role-may-do-what-its-row-of-the-permission-table-says-and-nothing-else));
a Billing member only reads; a Reviewer reaches only the share link
([Review](../review/)).

```quint
import identity as I from "../identity"
type Access = SignedOut | CodeShown | SignedIn
type Driver = Nobody | Local | Cloud
type Actor = Person | LocalHarness | CloudHarness | VibeCloud
type Work = {
  access: Access, driver: Driver, localLogin: bool, cloudLogin: bool, boxOffered: bool,
  cloudKey: bool, vendorHandsOff: bool, vendorCloud: bool, machineAway: bool, paused: bool,
  commits: int, uncommitted: int, carried: int,
  entries: int, handoffs: int, containerRuns: int, machineRuns: int,
  agentAsks: int, browserOpens: int, roleRefusals: int
}

pure val initial: Work = {
  access: SignedOut, driver: Nobody, localLogin: false, cloudLogin: false, boxOffered: false,
  cloudKey: false, vendorHandsOff: false, vendorCloud: false, machineAway: false, paused: false,
  commits: 0, uncommitted: 0, carried: 0,
  entries: 0, handoffs: 0, containerRuns: 0, machineRuns: 0,
  agentAsks: 0, browserOpens: 0, roleRefusals: 0
}
```

### Sign-in from a terminal shows a device code, and only the person confirms it

The person confirms the code on a VibeCloud page, after signing in there;
the page names the agent, the computer and the person.

```quint
pure def canRequestCode(w: Work): bool = w.access == SignedOut
pure def requestCode(w: Work): Work = { ...w, access: CodeShown }

pure def canConfirmCode(w: Work, by: Actor): bool = w.access == CodeShown and by == Person
pure def confirmCode(w: Work, by: Actor): Work = { ...w, access: SignedIn }
```

### A code that is not confirmed expires and signs nobody in

A device code expires 15 minutes after it is shown, unless the person has
confirmed it by then.

```quint
pure def canExpireCode(w: Work): bool = w.access == CodeShown
pure def expireCode(w: Work): Work = { ...w, access: SignedOut }
```

### Nothing happens to a thread before sign-in

No harness is signed in to its vendor and no key is added before then.

```quint
pure def alwaysNothingBeforeSignIn(w: Work): bool =
  w.access != SignedIn implies
    (w.driver == Nobody and not(w.localLogin) and not(w.cloudLogin) and not(w.cloudKey) and
     w.commits == 0 and w.uncommitted == 0 and w.entries == 0 and w.handoffs == 0 and
     w.containerRuns == 0)
```

### Only the person signs a harness in to its vendor, on their computer or in their cloud box where VibeCloud offers one for that vendor

VibeCloud holds no login: it only knows where one is. VibeCloud offers a
cloud box for the vendor where the vendor's terms allow it, so a login in the
cloud box is always in one VibeCloud offers; taking the offer back is the
agents spec's.

```quint
pure def signedInAt(place: Driver, w: Work): bool =
  (place == Local and w.localLogin) or (place == Cloud and w.cloudLogin)

pure def canOfferBox(w: Work, by: Actor): bool = by == VibeCloud and not(w.boxOffered)
pure def offerBox(w: Work, by: Actor): Work = { ...w, boxOffered: true }

pure def canSignInVendor(w: Work, place: Driver, by: Actor): bool =
  w.access == SignedIn and by == Person and place != Nobody and (place == Cloud implies w.boxOffered)
pure def signInVendor(w: Work, place: Driver, by: Actor): Work =
  if (place == Local) { ...w, localLogin: true } else { ...w, cloudLogin: true }

pure def alwaysCloudLoginOnlyWhereOffered(w: Work): bool = w.cloudLogin implies w.boxOffered
```

### Only the person adds a key, on which a harness in the cloud can drive their threads

A harness on a key runs in the project's container; the key's cap is the
agents spec's. A harness can drive where the person signed it in, and in the
cloud also on their key.

```quint
pure def canAddCloudKey(w: Work, by: Actor): bool =
  w.access == SignedIn and by == Person and not(w.cloudKey)
pure def addCloudKey(w: Work, by: Actor): Work = { ...w, cloudKey: true }

pure def mayDriveAt(place: Driver, w: Work): bool = signedInAt(place, w) or (place == Cloud and w.cloudKey)
```

### VibeCloud pauses the project and resumes it as billing says, and while it is paused nothing new starts for a thread

VibeCloud pauses the project when its spend reaches its cap, when the wallet
is empty or after a declined plan charge, and resumes it when billing says
([Billing](../billing/index.md#a-projects-builds-and-previews-are-paused-exactly-when-its-own-spend-has-reached-its-own-cap-or-everyones-are)).
While it is paused no harness is put in charge of a thread, no heavy command
runs in the project's container
([Containers](../containers/index.md#nothing-starts-for-a-stopped-project))
and no handoff goes but a vendor's own
([below](#while-the-project-is-paused-no-handoff-starts-but-a-vendors-own-handoff-to-its-own-cloud)).
What already runs may go on.

```quint
pure def canSetPaused(w: Work, paused: bool, by: Actor): bool = by == VibeCloud and paused != w.paused
pure def setPaused(w: Work, paused: bool, by: Actor): Work = { ...w, paused: paused }
```

### The person puts a harness that can drive in charge of a thread that nobody drives

It takes up the work the thread has; nothing was handed to it. Not while the
project is paused.

```quint
pure def canStartDriving(w: Work, place: Driver, by: Actor): bool =
  w.access == SignedIn and by == Person and w.driver == Nobody and mayDriveAt(place, w) and
  not(w.paused)
pure def startDriving(w: Work, place: Driver, by: Actor): Work =
  { ...w, driver: place, carried: 0, machineAway: false }
```

### A login goes when the person signs out or VibeCloud deletes the cloud box, and a thread it was driving waits for a driver unless the person's key carries it in the cloud

The person removes either login. VibeCloud removes only the cloud box's, with
the box or when the member leaves, is removed or deletes their account, and
never during a turn; neither harness removes one. A login on the person's
computer is theirs: when their account goes, VibeCloud only forgets the
computer's pairing. What the
harness on my computer said of its vendor goes with its login. A thread in the
vendor's own cloud runs on neither login and stays there, and a thread in the
cloud whose box login goes falls back to the person's key when they have one.
A thread that waits has no computer to go quiet.

```quint
pure def canRemoveVendorLogin(w: Work, place: Driver, by: Actor): bool =
  signedInAt(place, w) and (by == Person or (by == VibeCloud and place == Cloud))
pure def removeVendorLogin(w: Work, place: Driver, by: Actor): Work =
  val removed = if (place == Local) { ...w, localLogin: false, vendorHandsOff: false }
                else { ...w, cloudLogin: false }
  val left = if (w.driver == place and not(w.vendorCloud) and not(mayDriveAt(place, removed))) Nobody
             else w.driver
  { ...removed, driver: left, machineAway: w.machineAway and left == Local }
```

### The agent on my computer can drive a thread

```quint
pure def sometimesMyAgentDrives(w: Work): bool = w.driver == Local

pure val eval_witness_sometimesMyAgentDrives =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("startDriving", Local, Person))
```

### A heavy command the driving agent asks for runs in the project's container, wherever the agent is

An install, a check, a build, a test run or a dev server. Only the harness
that drives the thread asks, and not while its computer has gone quiet or
the project is paused. Each
is one more run of the container, also when my computer asked for it: a
laptop is never the limit.

```quint
pure def seatOf(who: Actor): Driver =
  if (who == LocalHarness) Local else if (who == CloudHarness) Cloud else Nobody

pure def canRunHeavyCommand(w: Work, by: Actor): bool =
  w.driver != Nobody and seatOf(by) == w.driver and not(w.machineAway) and not(w.paused)
pure def runHeavyCommand(w: Work, by: Actor): Work =
  { ...w, containerRuns: w.containerRuns + 1,
    machineRuns: if (w.driver == Local) w.machineRuns + 1 else w.machineRuns }

pure def alwaysMachineRunsAreContainerRuns(w: Work): bool =
  0 <= w.machineRuns and w.machineRuns <= w.containerRuns

pure def sometimesHeavyFromMyMachine(w: Work): bool = w.machineRuns > 0

pure val eval_witness_sometimesHeavyFromMyMachine =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("startDriving", Local, Person), ("runHeavyCommand", LocalHarness))
```

### From the agent the person may create a project, edit the PRD, start and stop threads, read checks, open a preview, ask for production and read usage, and nothing else

The agent asks through the VibeCloud connector, once its harness is signed
in; each ask it may make is done there and then. What the asks do is owned by
the projects, PRD, chat, checks, preview, deploy and billing specs. A thread
started or stopped this way is started or stopped by the person, since the
agent asks for them; the agent on a thread never starts one. Each ask is
done only as the person's role allows: creating a project, editing the PRD,
starting or stopping a thread and asking for production need Build, which
an Owner, an Admin and a Developer hold. The agent reads usage as the person
may: running and cap state for every member with a seat, dollars only with
SeeUsage.

```quint
type Ask = CreateProject | EditPrd | StartThread | StopThread | ReadChecks | OpenPreview
         | AskForProduction | ReadUsage | Approve | Pay | ChangeKey | ChangeMember | ChangeSetting

pure def fromTheAgent(ask: Ask): bool =
  ask == CreateProject or ask == EditPrd or ask == StartThread or ask == StopThread or
  ask == ReadChecks or ask == OpenPreview or ask == AskForProduction or ask == ReadUsage

pure def isHarness(by: Actor): bool = by == LocalHarness or by == CloudHarness

pure def needsBuild(ask: Ask): bool =
  ask == CreateProject or ask == EditPrd or ask == StartThread or ask == StopThread or
  ask == AskForProduction

pure def roleAllows(role: I::Role, ask: Ask): bool =
  if (needsBuild(ask)) I::may(role, I::Build)
  else if (ask == OpenPreview) I::may(role, I::Preview)
  else I::seated(role)

pure def canAskFromAgent(w: Work, ask: Ask, role: I::Role, by: Actor): bool =
  w.access == SignedIn and isHarness(by)
pure def askFromAgent(w: Work, ask: Ask, role: I::Role, by: Actor): Work =
  if (not(fromTheAgent(ask))) { ...w, browserOpens: w.browserOpens + 1 }
  else if (roleAllows(role, ask)) { ...w, agentAsks: w.agentAsks + 1 }
  else { ...w, roleRefusals: w.roleRefusals + 1 }

pure def sometimesTheAgentAsks(w: Work): bool = w.agentAsks > 0

pure val eval_witness_sometimesTheAgentAsks =
  (("requestCode", Person), ("confirmCode", Person),
   ("askFromAgent", CreateProject, I::Developer, LocalHarness))
```

### An ask the person's role cannot make is not done, and the agent is told the role cannot

Creating a project, editing the PRD, starting or stopping a thread and asking
for production need Build, and opening a preview needs Preview; an Owner, an
Admin and a Developer hold both, so a Billing member's agent starts no thread
and asks for nothing to ship. Reading checks and usage from
the agent needs a seat in the organization, which a Reviewer, who reads and
comments only in the review, does not have. The agent is told the person's
role cannot, and nothing else changes.

```quint
pure def lawWhatBuildsNeedsBuild(role: I::Role, ask: Ask): bool =
  (needsBuild(ask) and roleAllows(role, ask)) implies I::may(role, I::Build)

pure def lawABillingMembersAgentBuildsNothing(ask: Ask): bool =
  needsBuild(ask) implies not(roleAllows(I::Billing, ask))

pure def sometimesTheRoleCannot(w: Work): bool = w.roleRefusals > 0

pure val eval_witness_sometimesTheRoleCannot =
  (("requestCode", Person), ("confirmCode", Person),
   ("askFromAgent", StartThread, I::Billing, LocalHarness))
```

### An approval, a payment, a key, a member change or a setting asked for from the agent opens the browser, and the agent changes none of them

The person makes it there, signed in, as the approvals, billing, keys and
identity specs say. The ask itself signs no harness in or out, adds no key and
changes no driver.

```quint
pure def inTheBrowser(ask: Ask): bool =
  ask == Approve or ask == Pay or ask == ChangeKey or ask == ChangeMember or ask == ChangeSetting

pure def lawAnAskIsTheAgentsOrTheBrowsers(ask: Ask): bool = fromTheAgent(ask) iff not(inTheBrowser(ask))

pure def stepTheAgentChangesNoLoginKeyOrDriver(before: Work, after: Work): bool =
  (after.agentAsks != before.agentAsks or after.browserOpens != before.browserOpens or
   after.roleRefusals != before.roleRefusals) implies
    (after.access == before.access and after.localLogin == before.localLogin and
     after.cloudLogin == before.cloudLogin and after.cloudKey == before.cloudKey and
     after.driver == before.driver)

pure def sometimesTheBrowserOpens(w: Work): bool = w.browserOpens > 0

pure val eval_witness_sometimesTheBrowserOpens =
  (("requestCode", Person), ("confirmCode", Person), ("askFromAgent", Approve, I::Owner, LocalHarness))
```

## Story: Start on my computer, continue in the browser

> As a builder, I want to hand a thread from the harness on my computer to
> one in the cloud and back, with its branch, its uncommitted changes and a
> note of what was being done, so that closing my laptop never stops the
> work and my logins stay where I signed in.

When the computer that drives a thread goes quiet, the offer to continue in
the cloud is the thread's pinned strip and an item in Waiting on you. Its
confirm lists what moves, the branch, "Uncommitted changes as of" the time of
the last turn, and a note, and never a login. While the project is paused the
strip is the pause strip instead, with Billing's one action, unless the
vendor's own handoff takes the thread. The thread's ⋯ menu offers the
move back to my computer.

### Only the thread's one driver takes a turn or commits

A turn adds an entry to the history and may leave changes uncommitted, never
a negative number of them. A commit needs something uncommitted and leaves
nothing uncommitted; it adds a commit to the branch, not an entry to the
history. A computer that has gone quiet does neither until it is back. At
the end of each turn the harness sends the thread's uncommitted changes to
VibeCloud, so a handoff from a computer that has gone quiet carries them as
of its last turn.

```quint
pure def canTakeTurn(w: Work, edits: int, by: Actor): bool =
  w.driver != Nobody and seatOf(by) == w.driver and edits >= 0 and not(w.machineAway)
pure def takeTurn(w: Work, edits: int, by: Actor): Work =
  { ...w, uncommitted: w.uncommitted + edits, entries: w.entries + 1 }

pure def canCommitChanges(w: Work, by: Actor): bool =
  w.driver != Nobody and seatOf(by) == w.driver and w.uncommitted > 0 and not(w.machineAway)
pure def commitChanges(w: Work, by: Actor): Work =
  { ...w, commits: w.commits + 1, uncommitted: 0, carried: 0 }
```

### The harness on my computer, while signed in, says when its vendor has its own handoff to its own cloud

```quint
pure def canOfferVendorHandoff(w: Work, by: Actor): bool =
  by == LocalHarness and w.localLogin and not(w.vendorHandsOff)
pure def offerVendorHandoff(w: Work, by: Actor): Work = { ...w, vendorHandsOff: true }

pure def alwaysOfferNeedsMachineLogin(w: Work): bool = w.vendorHandsOff implies w.localLogin
```

### The person hands a thread to the other place, where they have already signed in, onto their key in the cloud, or where the vendor's own handoff takes it

The handoff is one more entry in the history: the note of what was being
done. The new driver is handed every uncommitted change. A vendor's own
handoff goes from my computer to its cloud and needs no login in my cloud box.
While the project is paused only a vendor's own handoff goes
([below](#while-the-project-is-paused-no-handoff-starts-but-a-vendors-own-handoff-to-its-own-cloud)).

```quint
pure def vendorTakes(target: Driver, w: Work): bool =
  w.driver == Local and target == Cloud and w.vendorHandsOff

pure def canHandOff(w: Work, target: Driver, by: Actor): bool =
  by == Person and w.driver != Nobody and target != w.driver and
  (mayDriveAt(target, w) or vendorTakes(target, w)) and
  (not(w.paused) or vendorTakes(target, w))
pure def handOff(w: Work, target: Driver, by: Actor): Work =
  { ...w, driver: target, vendorCloud: vendorTakes(target, w), carried: w.uncommitted,
    entries: w.entries + 1, handoffs: w.handoffs + 1, machineAway: false }
```

### While the project is paused, no handoff starts but a vendor's own handoff to its own cloud

A handoff to the person's cloud box or onto their key in the cloud would
start an agent in VibeCloud's cloud, and one back to my computer would start
an agent there, so neither goes until the project resumes. A vendor's own
handoff takes the thread to the vendor's cloud, which spends nothing at
VibeCloud, so it still goes. A login going is not a handoff.

```quint
pure def stepPausedHandsOnlyToTheVendor(before: Work, after: Work): bool =
  (before.paused and before.driver != Nobody and after.driver != Nobody and
   after.driver != before.driver) implies
    (after.vendorCloud and not(before.vendorCloud))

pure def sometimesHandedToTheVendorWhilePaused(w: Work): bool = w.paused and w.vendorCloud

pure val eval_witness_sometimesHandedToTheVendorWhilePaused =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("offerVendorHandoff", LocalHarness), ("startDriving", Local, Person),
   ("setPaused", true, VibeCloud), ("handOff", Cloud, Person))
```

### When the computer that drives a thread goes quiet, the thread offers to continue in the cloud wherever a handoff to the cloud is allowed

VibeCloud notices when the computer that drives a thread goes quiet: 2 minutes
pass without a heartbeat from its harness, as when its laptop closes. The
harness on it clears that when it is back. Only a thread my computer drives
can have its computer go quiet. On screen a computer that has gone quiet
shows as asleep. While the project is paused the thread offers the cloud only
where the vendor's own handoff takes it; otherwise its strip is the pause
strip instead, even when the person has a cloud box or a key.

```quint
pure def canLeaveMachine(w: Work, by: Actor): bool =
  by == VibeCloud and w.driver == Local and not(w.machineAway)
pure def leaveMachine(w: Work, by: Actor): Work = { ...w, machineAway: true }

pure def canMachineBack(w: Work, by: Actor): bool = by == LocalHarness and w.machineAway
pure def machineBack(w: Work, by: Actor): Work = { ...w, machineAway: false }

pure def offersTheCloud(w: Work): bool =
  w.driver == Local and w.machineAway and canHandOff(w, Cloud, Person)

pure def alwaysAwayOnlyWhileMyMachineDrives(w: Work): bool = w.machineAway implies w.driver == Local

pure def sometimesOffersTheCloudWhenTheLaptopCloses(w: Work): bool = offersTheCloud(w)

pure def sometimesQuietWhilePausedWithNoOffer(w: Work): bool =
  w.paused and w.machineAway and w.cloudKey and not(offersTheCloud(w))

pure val eval_witness_sometimesQuietWhilePausedWithNoOffer =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("addCloudKey", Person), ("startDriving", Local, Person), ("leaveMachine", VibeCloud),
   ("setPaused", true, VibeCloud))

pure val eval_witness_sometimesOffersTheCloudWhenTheLaptopCloses =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("offerVendorHandoff", LocalHarness), ("startDriving", Local, Person), ("leaveMachine", VibeCloud))
```

### Where the vendor has its own handoff to its own cloud, a handoff from my computer to the cloud is the vendor's, and no other is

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
ever negative. What the driver was handed is part of what is uncommitted.

```quint
pure def stepHistoryOnlyGrows(before: Work, after: Work): bool =
  after.entries >= before.entries and after.commits >= before.commits and
  after.handoffs >= before.handoffs

pure def alwaysCountsAreNotNegative(w: Work): bool =
  w.commits >= 0 and w.uncommitted >= 0 and w.entries >= 0 and w.handoffs >= 0 and
  0 <= w.carried and w.carried <= w.uncommitted
```

### The driver is a harness the person signed in where it runs, one on their key in the cloud, or one in the vendor's own cloud

```quint
pure def alwaysDriverIsSignedIn(w: Work): bool =
  w.driver == Nobody or mayDriveAt(w.driver, w) or w.vendorCloud
```

### A thread that has a driver is left without one only when the login it runs on goes

No turn, commit, command or handoff leaves it without one, and a thread in
the cloud keeps its driver while the person's key carries it. When the login
goes, the thread keeps its branch, its uncommitted changes and its history
until the person puts a harness that can drive in charge again.

```quint
pure def stepDriverGoesOnlyWithItsLogin(before: Work, after: Work): bool =
  (before.driver != Nobody and after.driver == Nobody) implies
    (signedInAt(before.driver, before) and not(mayDriveAt(before.driver, after)) and
     after.commits == before.commits and after.uncommitted == before.uncommitted and
     after.entries == before.entries)

pure def sometimesWaitingWithItsWork(w: Work): bool = w.driver == Nobody and w.uncommitted > 0

pure val eval_witness_sometimesWaitingWithItsWork =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("startDriving", Local, Person), ("takeTurn", 2, LocalHarness), ("removeVendorLogin", Local, Person))
```

### Work started on my computer continues in the cloud with its uncommitted changes

```quint
pure def sometimesContinuedInTheCloud(w: Work): bool = w.driver == Cloud and w.carried > 0

pure val eval_witness_sometimesContinuedInTheCloud =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("offerBox", VibeCloud), ("signInVendor", Cloud, Person), ("startDriving", Local, Person),
   ("takeTurn", 2, LocalHarness), ("handOff", Cloud, Person))
```

### Work started on my computer continues in the cloud on my key

```quint
pure def sometimesContinuedOnMyKey(w: Work): bool =
  w.driver == Cloud and w.carried > 0 and not(w.cloudLogin) and not(w.vendorCloud)

pure val eval_witness_sometimesContinuedOnMyKey =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("addCloudKey", Person), ("startDriving", Local, Person),
   ("takeTurn", 2, LocalHarness), ("handOff", Cloud, Person))
```

### Work continued in the cloud comes back to my computer with its uncommitted changes

```quint
pure def sometimesBackOnMyMachine(w: Work): bool = w.driver == Local and w.carried > 0 and w.handoffs >= 2

pure val eval_witness_sometimesBackOnMyMachine =
  (("requestCode", Person), ("confirmCode", Person), ("signInVendor", Local, Person),
   ("offerBox", VibeCloud), ("signInVendor", Cloud, Person), ("startDriving", Local, Person),
   ("takeTurn", 2, LocalHarness), ("handOff", Cloud, Person), ("handOff", Local, Person))
```
