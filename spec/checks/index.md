# Checks

One run of the checks on one push to a thread's branch: ten stages in a
fixed order, each paid for by the second when it really runs. Times are
whole seconds.
Why: [PRD, Checks](../product/prd.md#checks).

## Story: Check every change

> As a builder, I want every push to my thread's branch checked from restore
> to preview deploy, stopping at the first failure, so that I know a change
> is sound before anyone sees it.

On screen the checks of a thread sit under its Checks, and the stages are
named Set up, Generate, Model, Simulate, Replay, Types, Proofs, Tests,
Click-through and Deploy preview: restore is shown as Set up, page
exploration as Click-through and preview deploy as Deploy preview.

### A run takes a push through ten stages in order, and is running, passed, failed or cancelled

The stages are restore, generate, model, simulate, replay, types, proofs,
tests, page exploration and preview deploy. A run knows its position (how
many stages have passed), how many of those were reused from the cache, how
many seconds were billed, whether a cancel cut a stage off part way, and
whether it was opened in its thread. It starts running, before the first
stage, when the push arrives.

```quint
type Stage = Restore | Generate | Model | Simulate | Replay | Types | Proofs | Tests | Exploration | Preview
type Outcome = Running | Passed | Failed | Cancelled
type Run = { position: int, result: Outcome, reused: int, billed: int, cutOff: bool, opened: bool }

pure val stageCount = 10
pure val initial: Run =
  { position: 0, result: Running, reused: 0, billed: 0, cutOff: false, opened: false }
pure val secondsValues = Set(1, 30, 600)

pure def stageAt(place: int): Stage =
  if (place <= 1) Restore
  else if (place == 2) Generate
  else if (place == 3) Model
  else if (place == 4) Simulate
  else if (place == 5) Replay
  else if (place == 6) Types
  else if (place == 7) Proofs
  else if (place == 8) Tests
  else if (place == 9) Exploration
  else Preview

pure def upNext(r: Run): Stage = stageAt(r.position + 1)
pure def resultAt(place: int): Outcome = if (place >= stageCount) Passed else Running
```

### A stage runs only when every stage before it passed

The stage at the run's position runs for some seconds, which are billed.
Passing it moves the run to the next stage, and the tenth pass ends the run.

```quint
pure def canRunStage(r: Run, seconds: int): bool = r.result == Running and seconds > 0
pure def runStage(r: Run, seconds: int): Run =
  { ...r, position: r.position + 1, result: resultAt(r.position + 1), billed: r.billed + seconds }

pure val weight_runStage = 3
```

### A stage that fails ends the run where it stands

Its seconds are billed, and no later stage runs.

```quint
pure def canFailStage(r: Run, seconds: int): bool = r.result == Running and seconds > 0
pure def failStage(r: Run, seconds: int): Run = { ...r, result: Failed, billed: r.billed + seconds }
```

### A run passes only when all ten stages passed

```quint
pure def alwaysPassedMeansAllTen(r: Run): bool = (r.result == Passed) iff (r.position == stageCount)
```

### The position only advances, one stage at a time, and never past the last stage

```quint
pure def alwaysPositionIsAStage(r: Run): bool = 0 <= r.position and r.position <= stageCount

pure def stepPositionOnlyAdvances(before: Run, after: Run): bool =
  after.position == before.position or after.position == before.position + 1
```

### Every run ends: it passes, fails or is cancelled

The runner does not leave a running run waiting. It ends within ten events,
because each one passes a stage or ends the run.

```quint
pure def leadsToEnded(r: Run, later: Run): bool = later.result != Running

pure val fair_runStage = "weak"
pure val within_leadsToEnded = 10
```

### A run can pass all ten stages

```quint
pure def sometimesPassed(r: Run): bool = r.result == Passed and r.billed > 0

pure val eval_witness_sometimesPassed = (
  ("runStage", 30), ("runStage", 30), ("runStage", 30), ("runStage", 30), ("runStage", 30),
  ("runStage", 30), ("runStage", 30), ("runStage", 30), ("runStage", 30), ("runStage", 30)
)
```

### A run can fail at its proofs, with the six stages before them passed

```quint
pure def sometimesFailedAtProofs(r: Run): bool = r.result == Failed and upNext(r) == Proofs
```

### A failed run is opened in its thread, at the stage that failed

It is opened once and stays where it stopped, so the thread has the trace or
the failing rule of that stage, and its Checks open at that stage. Only a
failed run is opened. The thread records it as failed checks, and an agent
starts on it
([Chat](../chat/index.md#failing-checks-send-a-thread-back-to-work-and-an-agent-starts-on-it)).

```quint
pure def canOpenInThread(r: Run): bool = r.result == Failed and not(r.opened)
pure def openInThread(r: Run): Run = { ...r, opened: true }

pure def alwaysOnlyAFailureIsOpened(r: Run): bool = r.opened implies r.result == Failed
```

### Every failed run is opened in its thread

The runner does not leave a failure unreported: opening it is the next thing
that happens to it.

```quint
pure def leadsToFailureOpened(r: Run, later: Run): bool = r.result == Failed implies later.opened

pure val fair_openInThread = "weak"
pure val within_leadsToFailureOpened = 1
```

### A run that failed at its proofs can be opened there

```quint
pure def sometimesOpenedAtProofs(r: Run): bool = r.opened and upNext(r) == Proofs

pure val eval_witness_sometimesOpenedAtProofs = (
  ("runStage", 30), ("runStage", 30), ("runStage", 30), ("runStage", 30), ("runStage", 30),
  ("runStage", 30), ("failStage", 30), "openInThread"
)
```

## Story: Stop paying for stale runs

> As the person paying, I want a run cancelled the moment a newer push
> replaces it, and unchanged stages reused instead of run again, so that I
> pay only for checks that still matter.

No person cancels or re-runs a run by hand; a newer push, closing its
thread, deleting its project or suspending the organization cancels it.
What is running lists a run without a Stop, and stopping the agent that
pushed leaves it running
([Chat](../chat/index.md#anything-running-can-be-stopped-and-stopping-the-agent-stops-what-it-started)).

### A newer push to the same branch cancels a run that is still running

The stage the cancel cuts off is billed for the seconds it had run, as its
container was awake for them, and nothing after it is. A cancel that lands
before a stage has run for a second bills nothing.

```quint
pure def canSupersede(r: Run, spent: int): bool = r.result == Running and spent >= 0
pure def supersede(r: Run, spent: int): Run =
  { ...r, result: Cancelled, cutOff: spent > 0, billed: r.billed + spent }

pure val spentValues = Set(0, 1, 30)
```

### Closing its thread, deleting its project or suspending its organization cancels a run that is still running

Each of them stops the containers the run's stages execute in: closing a
thread stops everything under it
([Chat](../chat/index.md#the-person-can-close-a-thread-without-merging-it-and-everything-under-it-stops)),
deleting a project stops everything it runs
([Projects](../projects/index.md#an-owner-or-admin-deletes-an-active-project-which-stops-everything-it-runs-at-once-and-keeps-its-repository-its-data-and-its-mirror-setting)),
closing the organization deletes each of its projects, and suspending it
stops its containers
([Identity](../identity/index.md#suspending-an-organization-stops-its-sessions-containers-and-cloud-boxes-and-nothing-new-starts-until-it-is-reinstated)).
The run ends cancelled and is billed as a run a newer push cancelled: the
stage cut off is billed for the seconds it had run, nothing after it is,
and a cancel that lands before a stage has run for a second bills nothing.
A stage result that arrives after the cancel is not recorded.

```quint
pure def canStopWithItsWork(r: Run, spent: int): bool = r.result == Running and spent >= 0
pure def stopWithItsWork(r: Run, spent: int): Run =
  { ...r, result: Cancelled, cutOff: spent > 0, billed: r.billed + spent }
```

### Only a cancelled run has a stage cut off

```quint
pure def alwaysOnlyACancelCutsOff(r: Run): bool = r.cutOff implies r.result == Cancelled
```

### A stage whose inputs did not change is reused from the cache and bills nothing

It counts as passed, as if it had run, and is shown as reused, free.

```quint
pure def canReuseStage(r: Run): bool = r.result == Running
pure def reuseStage(r: Run): Run =
  { ...r, position: r.position + 1, result: resultAt(r.position + 1), reused: r.reused + 1 }

pure def stepReuseIsFree(before: Run, after: Run): bool =
  after.reused > before.reused implies after.billed == before.billed

pure val weight_reuseStage = 3
```

### Seconds are billed only for stages that really ran

The stages that ran are the passed ones that were not reused, the one that
failed and the one a cancel cut off. Each of them billed at least a second,
and nothing else billed anything: a step either runs no stage and bills
nothing, or runs one stage and bills its seconds, and nothing billed is
taken back.

```quint
pure def stagesRun(r: Run): int =
  r.position - r.reused + (if (r.result == Failed) 1 else 0) + (if (r.cutOff) 1 else 0)

pure def alwaysBilledOnlyForWork(r: Run): bool =
  0 <= r.reused and r.reused <= r.position and r.billed >= 0 and
  r.billed >= stagesRun(r) and (r.billed > 0 implies stagesRun(r) > 0)

pure def stepBilledExactlyWhenAStageRan(before: Run, after: Run): bool =
  (stagesRun(after) == stagesRun(before) and after.billed == before.billed) or
  (stagesRun(after) == stagesRun(before) + 1 and after.billed > before.billed)
```

### A finished run never changes, except that a failed one is opened

A passed, failed or cancelled run bills nothing more, and no later push,
closed thread, deleted project or suspension touches it. Opening a failed run in its thread changes nothing else about
it.

```quint
pure def stepFinishedOnlyOpens(before: Run, after: Run): bool =
  before.result != Running implies
    (after == before or (before.result == Failed and after == { ...before, opened: true }))
```

### Nothing happens to a passed or cancelled run

No stage runs, fails or is reused in it, no push, closed thread, deleted
project or suspension cancels it and it is not opened, whatever state it is
in, so a stage result that arrives late is not recorded.

```quint
pure def lawPassedOrCancelledTakesNoEvent(r: Run, seconds: int, spent: int): bool =
  (r.result == Passed or r.result == Cancelled) implies
    not(canRunStage(r, seconds) or canFailStage(r, seconds) or canSupersede(r, spent) or
      canStopWithItsWork(r, spent) or canReuseStage(r) or canOpenInThread(r))
```

### A run can be cancelled part way, with stages still to run

```quint
pure def sometimesCancelledPartWay(r: Run): bool = r.result == Cancelled and r.position >= 3
```

### A cancel can cut a stage off, and can land before anything was billed

```quint
pure def sometimesCutOffMidStage(r: Run): bool = r.cutOff and r.billed > 0
pure def sometimesCancelledForFree(r: Run): bool = r.result == Cancelled and r.billed == 0
```

### A run whose inputs did not change passes and bills nothing

```quint
pure def sometimesFreeRerun(r: Run): bool =
  r.result == Passed and r.reused == stageCount and r.billed == 0

pure val eval_witness_sometimesFreeRerun = (
  "reuseStage", "reuseStage", "reuseStage", "reuseStage", "reuseStage",
  "reuseStage", "reuseStage", "reuseStage", "reuseStage", "reuseStage"
)
```
