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
```

### Only the web targets ask nothing of the user

iOS and Android each need the user's developer account and a first app
record, macOS a Developer ID certificate, and Windows the user's choice of a
signing identity or of shipping unsigned. What asks nothing is built in a
Linux container, and what asks for one thing on a runner of its own system.

```quint
pure def itemsFor(target: Platform): int =
  if (target == Web or target == WebApp) 0
  else if (target == Ios or target == Android) 2
  else 1

pure def lawWhatAsksNothingIsBuiltInALinuxContainer(target: Platform): bool =
  (itemsFor(target) == 0 implies builtOn(target) == LinuxContainer) and
  (itemsFor(target) == 1 implies builtOn(target) != LinuxContainer)
```

### A store target starts with its checklist open, no signing key and no build

It counts the checklist items left, and knows whether its signing key is
present and released, its build, how many builds were started and the number
of the one on the test track (0 for none), that build's submission and its
approval, how many builds were submitted, and the device session: its idle
seconds, the seconds billed, the sessions opened and the recordings kept.

```quint
type Actor = Owner | Agent
type Build = NotBuilt | Building | Signing | Built | Failed
type Submission = NotSubmitted | AwaitingApproval | Submitted
type Device = NoDevice | Live | Ended
type StoreTarget = {
  todo: int, hasKey: bool, build: Build, keyOut: bool, started: int, tracked: int,
  submission: Submission, approved: bool, submissions: int,
  device: Device, idle: int, billed: int, opened: int, recordings: int
}

pure val initial: StoreTarget = {
  todo: itemsFor(Ios), hasKey: false, build: NotBuilt, keyOut: false, started: 0, tracked: 0,
  submission: NotSubmitted, approved: false, submissions: 0,
  device: NoDevice, idle: 0, billed: 0, opened: 0, recordings: 0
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

So a target that has ever built has both. One build runs at a time, and
builds are numbered from 1 as they start.

```quint
pure def underway(t: StoreTarget): bool = t.build == Building or t.build == Signing

pure def canStartBuild(t: StoreTarget): bool = t.todo == 0 and t.hasKey and not(underway(t))
pure def startBuild(t: StoreTarget): StoreTarget = { ...t, build: Building, started: t.started + 1 }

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

It replaces the build that was there, and starts with no request, approval
or submission of its own. A build that has not signed is never on the track.

```quint
pure def canFinishBuild(t: StoreTarget): bool = t.build == Signing
pure def finishBuild(t: StoreTarget): StoreTarget =
  { ...t, build: Built, keyOut: false, tracked: t.started, submission: NotSubmitted, approved: false }

pure def alwaysTheTrackHoldsTheLastBuildThatSigned(t: StoreTarget): bool =
  0 <= t.tracked and t.tracked <= t.started and ((t.build == NotBuilt) iff (t.started == 0)) and
  ((t.build == Built) iff (t.tracked == t.started and t.tracked > 0))
```

### A build that starts or fails leaves the test track as it was

Only a build that signs changes what is on the track, and a build sent for
store review stays sent until another takes its place there.

```quint
pure def stepOnlyABuildThatSignsChangesTheTrack(before: StoreTarget, after: StoreTarget): bool =
  (after.tracked != before.tracked implies (before.build == Signing and after.build == Built)) and
  (before.submission == Submitted implies (after.submission == Submitted or after.tracked != before.tracked))

pure def sometimesFailedWithTheLastBuildStillThere(t: StoreTarget): bool =
  t.build == Failed and t.tracked > 0 and t.submission == Submitted

pure val eval_witness_sometimesFailedWithTheLastBuildStillThere = (
  ("completeItem", Owner), ("completeItem", Owner), ("addKey", Owner), ("startBuild", Agent),
  ("beginSigning", Agent), ("finishBuild", Agent), ("requestReview", Agent), ("approveReview", Owner),
  ("submitForReview", Agent), ("startBuild", Agent), ("failBuild", Agent))
```

### A released key always comes back

This assumes the signing step is not put off for ever: it finishes or fails.

```quint
pure def leadsToKeyTakenBack(t: StoreTarget, later: StoreTarget): bool = t.keyOut implies not(later.keyOut)

pure val fair_finishBuild = "weak"
```

### Submitting for review waits for the owner's approval

Anyone on the project can ask to submit the build on the test track. Only
the owner approves, once for each request, or declines.

```quint
pure def canRequestReview(t: StoreTarget): bool = t.tracked > 0 and t.submission == NotSubmitted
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
  after.submissions == before.submissions or
  (after.submissions == before.submissions + 1 and before.approved and not(after.approved))
```

### An approval is only for the build that waits on the test track

```quint
pure def alwaysApprovalIsForTheWaitingBuild(t: StoreTarget): bool =
  (t.approved implies t.submission == AwaitingApproval) and
  (t.submission != NotSubmitted implies t.tracked > 0) and t.submissions >= 0
```

### A second build can be submitted, with a second approval

```quint
pure def sometimesSubmittedAgain(t: StoreTarget): bool = t.submission == Submitted and t.submissions >= 2

pure val eval_witness_sometimesSubmittedAgain = (
  ("completeItem", Owner), ("completeItem", Owner), ("addKey", Owner), ("startBuild", Agent),
  ("beginSigning", Agent), ("finishBuild", Agent), ("requestReview", Agent), ("approveReview", Owner),
  ("submitForReview", Agent), ("startBuild", Agent), ("beginSigning", Agent), ("finishBuild", Agent),
  ("requestReview", Agent), ("approveReview", Owner), ("submitForReview", Agent))
```

## Story: Try it on a device I don't own

> As a builder, I want my agent to try the app on a simulator, an emulator,
> a browser or a desktop I do not own, and to pay only for the seconds it is
> open, so that I see it work on a phone I never bought.

### Each target is tried on its own kind of device

A browser for the targets that ask nothing, a simulator or an emulator for
the two that ask for an account and an app record, a desktop for those that
ask for one thing. The iOS Simulator needs a Mac, the Android emulator and
the browser run on Linux, and a Windows build is tried on a desktop.

```quint
type DeviceKind = Simulator | Emulator | Browser | Desktop

pure def triedOn(target: Platform): DeviceKind =
  if (target == Ios) Simulator
  else if (target == Android) Emulator
  else if (target == Web or target == WebApp) Browser
  else Desktop

pure def lawTheDeviceFollowsWhatTheTargetAsks(target: Platform): bool =
  ((triedOn(target) == Browser) iff (itemsFor(target) == 0)) and
  ((triedOn(target) == Desktop) iff (itemsFor(target) == 1)) and
  ((triedOn(target) == Simulator or triedOn(target) == Emulator) iff (itemsFor(target) == 2))

pure def lawADeviceRunsWhereItsTargetIsBuilt(target: Platform): bool =
  (triedOn(target) == Simulator implies builtOn(target) == MacRunner) and
  ((triedOn(target) == Emulator or triedOn(target) == Browser) implies builtOn(target) == LinuxContainer) and
  (builtOn(target) == WindowsRunner implies triedOn(target) == Desktop)
```

### A run opens a session, using it starts its idle time again, and it ends when the run ends

```quint
pure def canOpenDevice(t: StoreTarget): bool = t.device != Live
pure def openDevice(t: StoreTarget): StoreTarget = { ...t, device: Live, idle: 0, opened: t.opened + 1 }

pure def canUseDevice(t: StoreTarget): bool = t.device == Live
pure def useDevice(t: StoreTarget): StoreTarget = { ...t, idle: 0 }

pure def canEndRun(t: StoreTarget): bool = t.device == Live
pure def endRun(t: StoreTarget): StoreTarget = { ...t, device: Ended, recordings: t.recordings + 1 }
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
  if (total >= idleLimit)
    { ...t, device: Ended, idle: total, billed: t.billed + charged, recordings: t.recordings + 1 }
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

### Every session that ends leaves a recording

The agent drives the device, so the recording is how the builder sees the
app work. Sessions are counted as they open, and a session that ends, with
its run or for idling, keeps its recording: there is one for every session
opened, but for the one still live, and a recording is never lost.

```quint
pure def alwaysEveryEndedSessionIsRecorded(t: StoreTarget): bool =
  t.recordings >= 0 and t.recordings == (if (t.device == Live) t.opened - 1 else t.opened)

pure def stepARecordingIsNeverLost(before: StoreTarget, after: StoreTarget): bool =
  after.recordings >= before.recordings

pure def sometimesBothEndingsWereRecorded(t: StoreTarget): bool =
  t.device == Ended and t.idle >= idleLimit and t.recordings >= 2
```
