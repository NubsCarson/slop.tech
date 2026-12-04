# App builds and stores

One target of one app that asks something of the user, here iOS: the
checklist only the user can finish, the signing key, the build, the test
track, the submission for store review and the store's answer or, for a
desktop target, the public download, and the device session an agent tries
the app in. The person is a
member who may build, as identity sets the roles: an Owner, an Admin or a
Developer. Only such a person completes the checklist, adds the signing key,
submits a build, always after their own passkey, and releases a download,
after their own passkey when their approval setting lists desktop releases. A
store or desktop build builds the latest checked version of main and writes
no branch. Each submission to a store, the store's answer and each desktop
release are recorded once in the organization's Activity. While billing
pauses the project's builds, no build or device session starts here. Times
are whole seconds. Why: [PRD, App
builds and stores](../product/prd.md#app-builds-and-stores).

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

iOS needs four items: the user's Apple Developer membership, an App Store
Connect API key, the app's first record in App Store Connect, and the
privacy answers. Android needs three: the user's Play Console account, Play
API access, and the app's first record in the Play Console. macOS needs a
Developer ID certificate, and Windows the user's choice of a signing
identity or of shipping unsigned. The App Store Connect API key and the Play
API access let VibeCloud upload the build: each is uploaded once, kept
encrypted for the organization and released only to the step that uploads.

```quint
pure def itemsFor(target: Platform): int =
  if (target == Web or target == WebApp) 0
  else if (target == Ios) 4
  else if (target == Android) 3
  else 1
```

### A store target starts with its checklist open, no signing key and no build

`tracked` is the number of the build on the test track, `sent` the number
of the build last sent for store review, `released` the number of the build
the store has put live, and `download` the number of the build that is
the public download, 0 for none. `submission` is where the latest request
stands: waiting on a person, sent and waiting for the store, in the store's
review, or the store's answer. On screen the steps are the test track,
"Apple review" or "Play review", and "App Store" or "Google Play".

```quint
type Actor = Person | Agent
type Build = NotBuilt | Building | Signing | Built | Failed
type Submission = NotSubmitted | AwaitingApproval | Submitted | InReview | Rejected | Released
type Device = NoDevice | Live | Ended
type StoreTarget = {
  todo: int, hasKey: bool, build: Build, keyOut: bool, started: int, tracked: int,
  submission: Submission, approved: bool, submissions: int, sent: int, released: int,
  rejections: int, download: int, recorded: int,
  device: Device, idle: int, billed: int, opened: int, recordings: int,
  paused: bool, waiting: bool, charged: int
}

pure val initial: StoreTarget = {
  todo: itemsFor(Ios), hasKey: false, build: NotBuilt, keyOut: false, started: 0, tracked: 0,
  submission: NotSubmitted, approved: false, submissions: 0, sent: 0, released: 0,
  rejections: 0, download: 0, recorded: 0,
  device: NoDevice, idle: 0, billed: 0, opened: 0, recordings: 0,
  paused: false, waiting: false, charged: 0
}
```

### Only a person, never the agent, ticks off a checklist item or adds the signing key

The person is a member who may build. On screen the checklist is "Your
part", and the key has no step of its own: for iOS and Android the person
adds it by uploading the store's API key in Your part (the App Store
Connect API key, Play API access), from which VibeCloud generates the
signing key once; for macOS and Windows it is the certificate or signing
identity the person uploads in Your part. Either way it is kept encrypted
for the organization. The checklist only counts down, and never below zero.

```quint
pure def canCompleteItem(t: StoreTarget, by: Actor): bool = by == Person and t.todo > 0
pure def completeItem(t: StoreTarget, by: Actor): StoreTarget = { ...t, todo: t.todo - 1 }

pure def canAddKey(t: StoreTarget, by: Actor): bool = by == Person and not(t.hasKey)
pure def addKey(t: StoreTarget, by: Actor): StoreTarget = { ...t, hasKey: true }

pure def alwaysChecklistIsNotNegative(t: StoreTarget): bool = t.todo >= 0
pure def stepChecklistOnlyCountsDown(before: StoreTarget, after: StoreTarget): bool = after.todo <= before.todo
```

### A store build cannot start until the checklist is complete and a signing key is present

So a target that has ever built has both. One build runs at a time, and
builds are numbered from 1 as they start. No build starts while builds are
paused, as the rules below say.

```quint
pure def underway(t: StoreTarget): bool = t.build == Building or t.build == Signing

pure def canStartBuild(t: StoreTarget): bool = t.todo == 0 and t.hasKey and not(underway(t)) and not(t.paused)
pure def startBuild(t: StoreTarget): StoreTarget = { ...t, build: Building, started: t.started + 1, waiting: false }

pure def alwaysBuildHadWhatItNeeds(t: StoreTarget): bool =
  t.build != NotBuilt implies (t.todo == 0 and t.hasKey)
```

### A build can start once the user has done their part

```quint
pure def sometimesBuildStarted(t: StoreTarget): bool = t.build == Building
```

### While builds are paused no store build, desktop build or device session starts

The project's builds are paused exactly when
[billing pauses them](../billing/index.md#a-projects-builds-and-previews-are-paused-exactly-when-its-own-spend-has-reached-its-own-cap-or-everyones-are):
at its own cap or the organization's, when the wallet is empty, or when the
plan charge was declined. Pausing and resuming are billing's step, never a
member's here, as
[nothing starts for a stopped project](../containers/index.md#nothing-starts-for-a-stopped-project).
While they stay paused no build starts and no device session opens: in place
of Build, Try on iPhone, Try on Android, Try on Mac, Try on PC and Try again,
the target offers billing's one action for the pause, raise the cap (Ask to
raise the cap to a member who may not), top up or Use another card. A build
or a session already going when builds pause goes on; how long a stage may
finish is Later in the PRD, and the seconds it works after the pause are
charged nothing, as
[containers charge nothing while a project is stopped](../containers/index.md#nothing-is-charged-for-a-container-while-its-project-is-stopped).

```quint
pure def canSetPaused(t: StoreTarget, paused: bool): bool = paused != t.paused
pure def setPaused(t: StoreTarget, paused: bool): StoreTarget =
  if (not(paused) and t.waiting)
    { ...t, paused: false, waiting: false, build: Building, started: t.started + 1 }
  else { ...t, paused: paused }

pure def stepNothingStartsWhilePaused(before: StoreTarget, after: StoreTarget): bool =
  (before.paused and after.paused) implies
    (after.started == before.started and after.opened == before.opened)

pure def sometimesABuildWentOnWhilePaused(t: StoreTarget): bool = t.paused and underway(t)

pure val eval_witness_sometimesABuildWentOnWhilePaused = (
  ("completeItem", Person), ("completeItem", Person), ("completeItem", Person),
  ("completeItem", Person), ("addKey", Person), ("startBuild", Agent), ("setPaused", true, Agent))
```

### A build asked for while builds are paused waits on its target, and starts when they resume

The agent in a thread may still ask for a build of a target whose checklist
is complete, which has a signing key and no build underway. The build waits
on the target as "Build N paused" with why, in billing's words (the cap
reached, the wallet empty, the trial credit used up or the plan charge
declined), beside billing's one action for it. One build waits at a time,
and only while builds are paused: the step that resumes them starts it.

```quint
pure def canAskToBuild(t: StoreTarget): bool =
  t.paused and not(t.waiting) and t.todo == 0 and t.hasKey and not(underway(t))
pure def askToBuild(t: StoreTarget): StoreTarget = { ...t, waiting: true }

pure def alwaysABuildWaitsOnlyWhilePaused(t: StoreTarget): bool =
  t.waiting implies (t.paused and t.todo == 0 and t.hasKey and not(underway(t)))

pure def stepAWaitingBuildStartsWhenBuildsResume(before: StoreTarget, after: StoreTarget): bool =
  (before.waiting and not(after.waiting)) implies
    (not(after.paused) and after.build == Building and after.started == before.started + 1)

pure def sometimesABuildWaitsOnThePause(t: StoreTarget): bool = t.waiting

pure val eval_witness_sometimesABuildWaitsOnThePause = (
  ("completeItem", Person), ("completeItem", Person), ("completeItem", Person),
  ("completeItem", Person), ("addKey", Person), ("setPaused", true, Agent), ("askToBuild", Agent))
```

## Story: Reach the store

> As a builder, I want a signed build on a test track, and nothing sent for
> store review without my say, so that I reach the store without handing
> over my keys or my name.

### The signing key is released only to the step that signs, and taken back when that step ends

A build archives the app before it signs, a step shown on screen as
"packaging". A build can fail before or while it signs; either way the key
is back.

```quint
pure def canBeginSigning(t: StoreTarget): bool = t.build == Building
pure def beginSigning(t: StoreTarget): StoreTarget = { ...t, build: Signing, keyOut: true }

pure def canFailBuild(t: StoreTarget): bool = underway(t)
pure def failBuild(t: StoreTarget): StoreTarget = { ...t, build: Failed, keyOut: false }

pure def alwaysKeyIsOutOnlyWhileSigning(t: StoreTarget): bool = t.keyOut iff (t.build == Signing)
```

### A build that signs goes to the test track, and no other build is there

It replaces the build that was there. A build that has not signed is never
on the track. A request waiting on a person ends with the build it was for;
a build already sent stays with the store.

```quint
pure def canFinishBuild(t: StoreTarget): bool = t.build == Signing
pure def finishBuild(t: StoreTarget): StoreTarget =
  { ...t, build: Built, keyOut: false, tracked: t.started, approved: false,
    submission: if (t.submission == AwaitingApproval) NotSubmitted else t.submission }

pure def alwaysTheTrackHoldsTheLastBuildThatSigned(t: StoreTarget): bool =
  0 <= t.tracked and t.tracked <= t.started and ((t.build == NotBuilt) iff (t.started == 0)) and
  ((t.build == Built) iff (t.tracked == t.started and t.tracked > 0))
```

### A build that starts or fails leaves the test track as it was

Only a build that signs changes what is on the track.

```quint
pure def stepOnlyABuildThatSignsChangesTheTrack(before: StoreTarget, after: StoreTarget): bool =
  after.tracked != before.tracked implies (before.build == Signing and after.build == Built)

pure def sometimesFailedWithTheLastBuildStillThere(t: StoreTarget): bool =
  t.build == Failed and t.tracked > 0 and t.submission == Submitted

pure val eval_witness_sometimesFailedWithTheLastBuildStillThere = (
  ("completeItem", Person), ("completeItem", Person), ("completeItem", Person),
  ("completeItem", Person), ("addKey", Person), ("startBuild", Agent),
  ("beginSigning", Agent), ("finishBuild", Agent), ("requestReview", Agent), ("approveReview", Person),
  ("submitForReview", Agent), ("startBuild", Agent), ("failBuild", Agent))
```

### A released key always comes back

This assumes the signing step is not put off for ever: it finishes or fails.

```quint
pure def leadsToKeyTakenBack(t: StoreTarget, later: StoreTarget): bool = t.keyOut implies not(later.keyOut)

pure val fair_finishBuild = "weak"
```

### Submitting for review waits for a person's approval

The agent asks to submit the build on the test track while no other
request waits and no build is with the store; a build already released is
not asked for again. The request goes to every member who may build, and
only a person answers it: the first to approve or decline settles it, so an
approved request is not declined after. The approval is one given through
approvals: a request or an approval not used within 24 hours lapses, and
the build must be asked for again. A member who may build can submit the
build themselves instead: their request and its approval are one step,
always taken after their own passkey. No setting lets a submission go
without a person's approval.

```quint
pure def canRequestReview(t: StoreTarget): bool =
  t.tracked > 0 and
  (t.submission == NotSubmitted or t.submission == Rejected or
    (t.submission == Released and t.tracked > t.sent))
pure def requestReview(t: StoreTarget): StoreTarget = { ...t, submission: AwaitingApproval }

pure def canApproveReview(t: StoreTarget, by: Actor): bool =
  by == Person and t.submission == AwaitingApproval and not(t.approved)
pure def approveReview(t: StoreTarget, by: Actor): StoreTarget = { ...t, approved: true }

pure def canDeclineReview(t: StoreTarget, by: Actor): bool =
  by == Person and t.submission == AwaitingApproval and not(t.approved)
pure def declineReview(t: StoreTarget, by: Actor): StoreTarget = { ...t, submission: NotSubmitted, approved: false }

pure def canLapseRequest(t: StoreTarget): bool = t.submission == AwaitingApproval
pure def lapseRequest(t: StoreTarget): StoreTarget = { ...t, submission: NotSubmitted, approved: false }

pure def canSubmitForReview(t: StoreTarget): bool = t.submission == AwaitingApproval and t.approved
pure def submitForReview(t: StoreTarget): StoreTarget =
  { ...t, submission: Submitted, approved: false, submissions: t.submissions + 1, sent: t.tracked,
    recorded: t.recorded + 1 }

pure val eval_witness_canDeclineReview = (
  ("completeItem", Person), ("completeItem", Person), ("completeItem", Person),
  ("completeItem", Person), ("addKey", Person), ("startBuild", Agent),
  ("beginSigning", Agent), ("finishBuild", Agent), ("requestReview", Agent), ("declineReview", Person))
```

### A build sent for store review stays with the store until the store answers

The store takes the build into its review, then approves or rejects it. No
newer build on the track, and nothing VibeCloud does, takes it back.

```quint
pure def withTheStore(s: Submission): bool = s == Submitted or s == InReview

pure def canBeginStoreReview(t: StoreTarget): bool = t.submission == Submitted
pure def beginStoreReview(t: StoreTarget): StoreTarget = { ...t, submission: InReview }

pure def stepASubmissionStaysWithTheStoreUntilItAnswers(before: StoreTarget, after: StoreTarget): bool =
  withTheStore(before.submission) implies
    (after.sent == before.sent and
      (withTheStore(after.submission) or after.submission == Released or after.submission == Rejected))
```

### A submission names one release track: App Store or TestFlight external testers for iOS, Google Play or Closed testing for Android

The person chooses the track when the build is sent, and only these are
offered. Each is reached through Apple's or Google's review, as the rules
below say. The test track every build that signs is uploaded to
(TestFlight internal testing, Play internal testing, shown simply as
TestFlight and Play testing) is not a release track, and no other target
has one.

```quint
type ReleaseTrack = AppStore | TestFlightExternal | GooglePlay | PlayClosedTesting

pure def releaseTracks(target: Platform): Set[ReleaseTrack] =
  if (target == Ios) Set(AppStore, TestFlightExternal)
  else if (target == Android) Set(GooglePlay, PlayClosedTesting)
  else Set()
```

### The store's approval puts the build live with no second approval

The person approved it when it was sent, so nothing more is asked of them:
the build goes live on the release track chosen when it was sent. Only the
store's approval changes the live build, and it is always the build that was
sent.

```quint
pure def canReleaseInStore(t: StoreTarget): bool = t.submission == InReview
pure def releaseInStore(t: StoreTarget): StoreTarget =
  { ...t, submission: Released, released: t.sent, recorded: t.recorded + 1 }

pure def alwaysTheReleaseWasSent(t: StoreTarget): bool =
  0 <= t.released and t.released <= t.sent and t.sent <= t.tracked and
  ((withTheStore(t.submission) or t.submission == Rejected) implies t.sent > 0)

pure def stepOnlyTheStoresApprovalReleases(before: StoreTarget, after: StoreTarget): bool =
  after.released != before.released implies
    (before.submission == InReview and after.submission == Released and after.released == before.sent)

pure def sometimesReleased(t: StoreTarget): bool = t.released > 0 and t.submission == Released
```

### The store's rejection shows on the target and in the thread that submitted it, and waits on the person

The target shows "Rejected" with the store's reason, and the thread that
submitted the build gets a message carrying that reason. The rejection
stands in Waiting on you, as a request for approval does, until a build is
asked for again: the same build, once the store's request is met outside the
app, or a newer one. Nothing is sent again without a new approval.

```quint
pure def waitsOnYou(t: StoreTarget): bool = t.submission == AwaitingApproval or t.submission == Rejected

pure def canRejectInStore(t: StoreTarget): bool = t.submission == InReview
pure def rejectInStore(t: StoreTarget): StoreTarget =
  { ...t, submission: Rejected, rejections: t.rejections + 1, recorded: t.recorded + 1 }

pure def stepARejectionWaitsOnYouUntilAskedAgain(before: StoreTarget, after: StoreTarget): bool =
  after.rejections >= before.rejections and
  (after.rejections != before.rejections implies
    (before.submission == InReview and after.submission == Rejected and after.rejections == before.rejections + 1)) and
  (before.submission == Rejected implies (after.submission == Rejected or after.submission == AwaitingApproval))

pure def sometimesReleasedAfterARejection(t: StoreTarget): bool = t.submission == Released and t.rejections >= 1

pure val eval_witness_sometimesReleasedAfterARejection = (
  ("completeItem", Person), ("completeItem", Person), ("completeItem", Person),
  ("completeItem", Person), ("addKey", Person), ("startBuild", Agent),
  ("beginSigning", Agent), ("finishBuild", Agent), ("requestReview", Agent), ("approveReview", Person),
  ("submitForReview", Agent), ("beginStoreReview", Agent), ("rejectInStore", Agent), ("requestReview", Agent),
  ("approveReview", Person), ("submitForReview", Agent), ("beginStoreReview", Agent), ("releaseInStore", Agent))
```

### A desktop build becomes the public download only on an approval, and installed apps update to it from the feed

The candidate is the build on the test track, asked for and approved as a
store submission is, or released by a member who may build after their own
passkey when their setting lists desktop releases, and the approval is used
up. No store reviews it: it
becomes the download at once. The update feed offers `download`, so
installed apps update to the approved build and to no other. The download
is always a build that has been on the track.

```quint
pure def canPublishDownload(t: StoreTarget): bool =
  t.tracked > 0 and t.submission == AwaitingApproval and t.approved
pure def publishDownload(t: StoreTarget): StoreTarget =
  { ...t, download: t.tracked, sent: t.tracked, submission: Released, approved: false,
    submissions: t.submissions + 1, recorded: t.recorded + 1 }

pure def alwaysTheDownloadWasOnTheTrack(t: StoreTarget): bool = 0 <= t.download and t.download <= t.tracked

pure def stepTheDownloadChangesOnlyOnAnApproval(before: StoreTarget, after: StoreTarget): bool =
  after.download != before.download implies
    (before.approved and after.download == before.tracked and not(after.approved))

pure def sometimesDownloadPublished(t: StoreTarget): bool = t.download > 0

pure val eval_witness_sometimesDownloadPublished = (
  ("completeItem", Person), ("completeItem", Person), ("completeItem", Person),
  ("completeItem", Person), ("addKey", Person), ("startBuild", Agent),
  ("beginSigning", Agent), ("finishBuild", Agent), ("requestReview", Agent), ("approveReview", Person),
  ("publishDownload", Agent))
```

### Every submission uses up one approval

```quint
pure def stepSubmissionUsesAnApproval(before: StoreTarget, after: StoreTarget): bool =
  after.submissions == before.submissions or
  (after.submissions == before.submissions + 1 and before.approved and not(after.approved))
```

### An approval is only for the build that waits on the test track

A build that takes its place on the track ends the request and the approval,
and never a submission already with the store.

```quint
pure def alwaysApprovalIsForTheWaitingBuild(t: StoreTarget): bool =
  (t.approved implies t.submission == AwaitingApproval) and
  (t.submission != NotSubmitted implies t.tracked > 0) and t.submissions >= 0

pure def stepAnApprovalDiesWithItsBuild(before: StoreTarget, after: StoreTarget): bool =
  after.tracked != before.tracked implies (after.submission != AwaitingApproval and not(after.approved))
```

### A second build can be submitted, with a second approval

```quint
pure def sometimesSubmittedAgain(t: StoreTarget): bool = t.submission == Submitted and t.submissions >= 2

pure val eval_witness_sometimesSubmittedAgain = (
  ("completeItem", Person), ("completeItem", Person), ("completeItem", Person),
  ("completeItem", Person), ("addKey", Person), ("startBuild", Agent),
  ("beginSigning", Agent), ("finishBuild", Agent), ("requestReview", Agent), ("approveReview", Person),
  ("submitForReview", Agent), ("beginStoreReview", Agent), ("releaseInStore", Agent), ("startBuild", Agent),
  ("beginSigning", Agent), ("finishBuild", Agent), ("requestReview", Agent), ("approveReview", Person),
  ("submitForReview", Agent))
```

### Every store submission, store answer and desktop release is recorded once

Each adds one entry to Team › Activity, saying who, when and from which
channel: a submission with the build and the store, the store's approval or
rejection with the build and, for a rejection, the store's reason, and a
desktop release with the build. The store taking a build into its review is
not recorded. The approval that let a submission or a release through is its
own entry, written by Approvals.

```quint
pure def recordedHere(via: str): bool =
  via == "submitForReview" or via == "releaseInStore" or via == "rejectInStore" or via == "publishDownload"

pure def stepSubmissionsAnswersAndReleasesAreRecorded(before: StoreTarget, via: str, after: StoreTarget): bool =
  recordedHere(via) implies after.recorded == before.recorded + 1
```

### Nothing else in builds adds an entry to the record, and nothing takes one away

```quint
pure def stepOnlySubmissionsAnswersAndReleasesAddAnEntry(before: StoreTarget, via: str, after: StoreTarget): bool =
  not(recordedHere(via)) implies after.recorded == before.recorded
```

## Story: Try it on a device I don't own

> As a builder, I want my agent to try the app on a simulator, an emulator,
> a browser or a desktop I do not own, and to pay only for the seconds it is
> open, so that I see it work on a phone I never bought.

A session is opened from its target in Ship, with "Try on iPhone", "Try on
Android", "Try on Mac" or "Try on PC", or by an agent in a thread, and it is
shown on that target. The agent drives the device; the person can only stop
the session, or try again, which opens a new one.

### Each target is tried on its own kind of device

The iOS Simulator needs a Mac, the Android emulator and the browser run on
Linux, and a Windows build is tried on a desktop.

```quint
type DeviceKind = Simulator | Emulator | Browser | Desktop

pure def triedOn(target: Platform): DeviceKind =
  if (target == Ios) Simulator
  else if (target == Android) Emulator
  else if (target == Web or target == WebApp) Browser
  else Desktop

pure def lawADeviceRunsWhereItsTargetIsBuilt(target: Platform): bool =
  (triedOn(target) == Simulator implies builtOn(target) == MacRunner) and
  ((triedOn(target) == Emulator or triedOn(target) == Browser) implies builtOn(target) == LinuxContainer) and
  (builtOn(target) == WindowsRunner implies triedOn(target) == Desktop)
```

### A run opens a session, using it starts its idle time again, and it ends when the run ends

No session opens while builds are paused.

```quint
pure def canOpenDevice(t: StoreTarget): bool = t.device != Live and not(t.paused)
pure def openDevice(t: StoreTarget): StoreTarget = { ...t, device: Live, idle: 0, opened: t.opened + 1 }

pure def canUseDevice(t: StoreTarget): bool = t.device == Live
pure def useDevice(t: StoreTarget): StoreTarget = { ...t, idle: 0 }

pure def canEndRun(t: StoreTarget): bool = t.device == Live
pure def endRun(t: StoreTarget): StoreTarget = { ...t, device: Ended, recordings: t.recordings + 1 }
```

### Time passing bills a live session by the second, and closes it after 10 idle minutes

Seconds past the limit are not billed: the session was already gone. Each
billed second is charged, except while builds are paused.

```quint
pure val idleLimit = 600
pure val secondsValues = Set(1, 60, 599, 600, 3600)

pure def atMost(a: int, b: int): int = if (a < b) a else b

pure def canElapse(t: StoreTarget, seconds: int): bool = seconds > 0 and t.device == Live
pure def elapse(t: StoreTarget, seconds: int): StoreTarget =
  val billable = atMost(seconds, idleLimit - t.idle)
  val total = t.idle + billable
  val owed = if (t.paused) t.charged else t.charged + billable
  if (total >= idleLimit)
    { ...t, device: Ended, idle: total, billed: t.billed + billable, charged: owed, recordings: t.recordings + 1 }
  else { ...t, idle: total, billed: t.billed + billable, charged: owed }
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

### A session open when builds pause goes on, its seconds billed and charged nothing

Seconds billed while builds are not paused are charged, one for one; the
seconds of a session that goes on after the pause are billed on it and
charged nothing, and what is not charged then is not owed later.

```quint
pure def alwaysChargedNoMoreThanBilled(t: StoreTarget): bool = 0 <= t.charged and t.charged <= t.billed

pure def stepNothingIsChargedForASessionWhilePaused(before: StoreTarget, after: StoreTarget): bool =
  if (before.paused) after.charged == before.charged
  else after.charged - before.charged == after.billed - before.billed

pure def sometimesASessionWentOnWhilePaused(t: StoreTarget): bool =
  t.paused and t.device == Live and t.billed > t.charged

pure val eval_witness_sometimesASessionWentOnWhilePaused = (
  ("openDevice", Agent), ("setPaused", true, Agent), ("elapse", 60, Agent))
```

### A session can end with its run, or be closed for idling

```quint
pure def sometimesEndedWithItsRun(t: StoreTarget): bool = t.device == Ended and t.idle < idleLimit and t.billed > 0
pure def sometimesClosedAtTheIdleLimit(t: StoreTarget): bool = t.device == Ended and t.idle >= idleLimit
```

### Every session that ends leaves a recording

The agent drives the device, so the recording is how the builder sees the
app work: the target shows it as "Watch recording". A recording is never
lost.

```quint
pure def alwaysEveryEndedSessionIsRecorded(t: StoreTarget): bool =
  t.recordings >= 0 and t.recordings == (if (t.device == Live) t.opened - 1 else t.opened)

pure def stepARecordingIsNeverLost(before: StoreTarget, after: StoreTarget): bool =
  after.recordings >= before.recordings

pure def sometimesBothEndingsWereRecorded(t: StoreTarget): bool =
  t.device == Ended and t.idle >= idleLimit and t.recordings >= 2
```
