# App builds and stores

One store target of one app, here iOS: the checklist only the user can
finish, the signing key, the build, the test track, the submission for store
review, and the device session an agent tries the app in. Times are whole
seconds. Why: [PRD, App builds and stores](../product/prd.md#app-builds-and-stores).

## Story: Build for every screen

> As a builder, I want my project built for the web, phones and desktops on
> machines I do not own, so that I ship everywhere without a Mac, a Windows
> PC or a build pipeline.

### An app is built for the web, as an installable web app, and for iOS, Android, macOS and Windows

VibeCloud operates the runner each one is built on: a Mac for the Apple
targets, Windows for Windows, a Linux container for the rest.

```quint
type Platform = Web | WebApp | Ios | Android | MacOs | Windows
type Runner = LinuxContainer | MacRunner | WindowsRunner

pure def builtOn(target: Platform): Runner =
  if (target == Ios or target == MacOs) MacRunner
  else if (target == Windows) WindowsRunner
  else LinuxContainer

pure def lawOnlyAppleTargetsBuildOnAMac(target: Platform): bool =
  (builtOn(target) == MacRunner) iff (target == Ios or target == MacOs)
```

### Only the web targets ask nothing of the user

iOS and Android each need the user's developer account and a first app
record, macOS a Developer ID certificate, and Windows the user's choice of a
signing identity or of shipping unsigned.

```quint
pure def itemsFor(target: Platform): int =
  if (target == Web or target == WebApp) 0
  else if (target == Ios or target == Android) 2
  else 1

pure def lawOnlyWebAsksNothing(target: Platform): bool =
  (itemsFor(target) == 0) iff (target == Web or target == WebApp)
```

### A store target starts with its checklist open, no signing key and no build

It counts the checklist items left, and knows whether its signing key is
present and released, its build, whether that build is on the test track,
its submission and the approval for it, how many builds were submitted, and
the device session: its idle seconds and the seconds billed.

```quint
type Actor = Owner | Agent
type Build = NotBuilt | Building | Signing | Built | Failed
type Submission = NotSubmitted | AwaitingApproval | Submitted
type Device = NoDevice | Live | Ended
type StoreTarget = {
  todo: int, hasKey: bool, build: Build, keyOut: bool, onTestTrack: bool,
  submission: Submission, approved: bool, submissions: int,
  device: Device, idle: int, billed: int
}

pure val initial: StoreTarget = {
  todo: itemsFor(Ios), hasKey: false, build: NotBuilt, keyOut: false, onTestTrack: false,
  submission: NotSubmitted, approved: false, submissions: 0,
  device: NoDevice, idle: 0, billed: 0
}
```

### Only the owner ticks off a checklist item or adds the signing key

The key is generated or uploaded once. The checklist only counts down, and
never below zero.

```quint
pure def canCompleteItem(t: StoreTarget, by: Actor): bool = by == Owner and t.todo > 0
pure def completeItem(t: StoreTarget, by: Actor): StoreTarget = { ...t, todo: t.todo - 1 }

pure def canAddKey(t: StoreTarget, by: Actor): bool = by == Owner and not(t.hasKey)
pure def addKey(t: StoreTarget, by: Actor): StoreTarget = { ...t, hasKey: true }

pure def alwaysChecklistIsNotNegative(t: StoreTarget): bool = t.todo >= 0
pure def stepChecklistOnlyCountsDown(before: StoreTarget, after: StoreTarget): bool = after.todo <= before.todo
```

### A store build cannot start until the checklist is complete and a signing key is present

So a target that has ever built has both. A new build replaces the last
one: it leaves the test track, and a request or an approval to submit the
old build is dropped with it.

```quint
pure def underway(t: StoreTarget): bool = t.build == Building or t.build == Signing

pure def canStartBuild(t: StoreTarget): bool = t.todo == 0 and t.hasKey and not(underway(t))
pure def startBuild(t: StoreTarget): StoreTarget =
  { ...t, build: Building, onTestTrack: false, submission: NotSubmitted, approved: false }

pure def alwaysBuildHadWhatItNeeds(t: StoreTarget): bool =
  t.build != NotBuilt implies (t.todo == 0 and t.hasKey)
```

### A build can start once the owner has done their part

```quint
pure def sometimesBuildStarted(t: StoreTarget): bool = t.build == Building
```

## Story: Reach the store

> As a builder, I want a signed build on a test track, and nothing sent for
> store review without my say, so that I reach the store without handing
> over my keys or my name.

### The signing key is released only to the step that signs, and taken back when that step ends

A build can fail before or while it signs; either way the key is back.

```quint
pure def canBeginSigning(t: StoreTarget): bool = t.build == Building
pure def beginSigning(t: StoreTarget): StoreTarget = { ...t, build: Signing, keyOut: true }

pure def canFailBuild(t: StoreTarget): bool = underway(t)
pure def failBuild(t: StoreTarget): StoreTarget = { ...t, build: Failed, keyOut: false }

pure def alwaysKeyIsOutOnlyWhileSigning(t: StoreTarget): bool = t.keyOut iff (t.build == Signing)
```

### A build that signs goes to the test track, and no other build is there

```quint
pure def canFinishBuild(t: StoreTarget): bool = t.build == Signing
pure def finishBuild(t: StoreTarget): StoreTarget = { ...t, build: Built, keyOut: false, onTestTrack: true }

pure def alwaysOnlyABuiltBuildIsOnTheTrack(t: StoreTarget): bool = t.onTestTrack iff (t.build == Built)
```

### A released key always comes back

```quint
pure def leadsToKeyTakenBack(t: StoreTarget, later: StoreTarget): bool = t.keyOut implies not(later.keyOut)

pure val fair_finishBuild = "weak"
```

### Submitting for review waits for the owner's approval

Anyone on the project can ask to submit the build on the test track. Only
the owner approves, once for each request, or declines.

```quint
pure def canRequestReview(t: StoreTarget): bool = t.onTestTrack and t.submission == NotSubmitted
pure def requestReview(t: StoreTarget): StoreTarget = { ...t, submission: AwaitingApproval }

pure def canApproveReview(t: StoreTarget, by: Actor): bool =
  by == Owner and t.submission == AwaitingApproval and not(t.approved)
pure def approveReview(t: StoreTarget, by: Actor): StoreTarget = { ...t, approved: true }

pure def canDeclineReview(t: StoreTarget, by: Actor): bool = by == Owner and t.submission == AwaitingApproval
pure def declineReview(t: StoreTarget, by: Actor): StoreTarget = { ...t, submission: NotSubmitted, approved: false }

pure def canSubmitForReview(t: StoreTarget): bool = t.submission == AwaitingApproval and t.approved
pure def submitForReview(t: StoreTarget): StoreTarget =
  { ...t, submission: Submitted, approved: false, submissions: t.submissions + 1 }

pure val eval_witness_canDeclineReview = (
  ("completeItem", Owner), ("completeItem", Owner), ("addKey", Owner), ("startBuild", Agent),
  ("beginSigning", Agent), ("finishBuild", Agent), ("requestReview", Agent), ("declineReview", Owner))
```

### Every submission uses up one approval

```quint
pure def stepSubmissionUsesAnApproval(before: StoreTarget, after: StoreTarget): bool =
  after.submissions >= before.submissions and
  (after.submissions > before.submissions implies (before.approved and not(after.approved)))
```

### An approval is only for the build that waits on the test track

```quint
pure def alwaysApprovalIsForTheWaitingBuild(t: StoreTarget): bool =
  (t.approved implies t.submission == AwaitingApproval) and
  (t.submission != NotSubmitted implies t.onTestTrack) and t.submissions >= 0
```

### A second build can be submitted, with a second approval

```quint
pure def sometimesSubmittedAgain(t: StoreTarget): bool = t.submission == Submitted and t.submissions >= 2

pure val eval_witness_sometimesSubmittedAgain = (
  ("completeItem", Owner), ("completeItem", Owner), ("addKey", Owner),
  ("startBuild", Agent), ("beginSigning", Agent), ("finishBuild", Agent),
  ("requestReview", Agent), ("approveReview", Owner), ("submitForReview", Agent),
  ("startBuild", Agent), ("beginSigning", Agent), ("finishBuild", Agent),
  ("requestReview", Agent), ("approveReview", Owner), ("submitForReview", Agent))
```

## Story: Try it on a device I don't own

> As a builder, I want my agent to try the app on a simulator, an emulator,
> a browser or a desktop I do not own, and to pay only for the seconds it is
> open, so that I see it work on a phone I never bought.

### Each target is tried on its own kind of device

```quint
type DeviceKind = Simulator | Emulator | Browser | Desktop

pure def triedOn(target: Platform): DeviceKind =
  if (target == Ios) Simulator
  else if (target == Android) Emulator
  else if (target == Web or target == WebApp) Browser
  else Desktop

pure def lawPhoneTargetsAreTriedOnPhones(target: Platform): bool =
  ((triedOn(target) == Simulator) iff (target == Ios)) and ((triedOn(target) == Emulator) iff (target == Android))
```

### A run opens a session, using it starts its idle time again, and it ends when the run ends

```quint
pure def canOpenDevice(t: StoreTarget): bool = t.device != Live
pure def openDevice(t: StoreTarget): StoreTarget = { ...t, device: Live, idle: 0 }

pure def canUseDevice(t: StoreTarget): bool = t.device == Live
pure def useDevice(t: StoreTarget): StoreTarget = { ...t, idle: 0 }

pure def canEndRun(t: StoreTarget): bool = t.device == Live
pure def endRun(t: StoreTarget): StoreTarget = { ...t, device: Ended }
```

### Time passing bills a live session by the second, and closes it after 10 idle minutes

Seconds past the limit are not billed: the session was already gone.

```quint
pure val idleLimit = 600
pure val secondsValues = Set(1, 60, 599, 600, 3600)

pure def atMost(a: int, b: int): int = if (a < b) a else b

pure def canElapse(t: StoreTarget, seconds: int): bool = seconds > 0 and t.device == Live
pure def elapse(t: StoreTarget, seconds: int): StoreTarget =
  val charged = atMost(seconds, idleLimit - t.idle)
  val total = t.idle + charged
  if (total >= idleLimit) { ...t, device: Ended, idle: total, billed: t.billed + charged }
  else { ...t, idle: total, billed: t.billed + charged }
```

### A live session has been idle for less than the limit

```quint
pure def alwaysLiveSessionIsUnderTheIdleLimit(t: StoreTarget): bool =
  0 <= t.idle and t.idle <= idleLimit and (t.device == Live implies t.idle < idleLimit) and t.billed >= 0
```

### Only a live session is billed, one second for each second it stayed open

```quint
pure def stepOnlyALiveSessionIsBilled(before: StoreTarget, after: StoreTarget): bool =
  after.billed >= before.billed and
  (before.device != Live implies after.billed == before.billed) and
  (after.billed > before.billed implies after.billed - before.billed == after.idle - before.idle)
```

### A session can end with its run, or be closed for idling

```quint
pure def sometimesEndedWithItsRun(t: StoreTarget): bool = t.device == Ended and t.idle < idleLimit and t.billed > 0
pure def sometimesClosedAtTheIdleLimit(t: StoreTarget): bool = t.device == Ended and t.idle >= idleLimit
```
