# Checks

One run of the checks on one push to a thread's branch: ten stages in a
fixed order, each paid for by the second when it really runs. Times are
whole seconds.
Why: [PRD, Checks](../product/prd.md#checks).

## Story: Check every change

> As a builder, I want every push to my thread's branch checked from restore
> to preview deploy, stopping at the first failure, so that I know a change
> is sound before anyone sees it.

### A run takes a push through ten stages in order, and is running, passed, failed or cancelled

The stages are restore, generate, model, simulate, replay, types, proofs,
tests, page exploration and preview deploy. A run knows its position (how
many stages have passed), how many of those were reused from the cache, and
how many seconds were billed. It starts running, before the first stage,
when the push arrives.

```quint
type Stage = Restore | Generate | Model | Simulate | Replay | Types | Proofs | Tests | Exploration | Preview
type Outcome = Running | Passed | Failed | Cancelled
type Run = { position: int, result: Outcome, reused: int, billed: int }

pure val stageCount = 10
pure val initial: Run = { position: 0, result: Running, reused: 0, billed: 0 }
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

The runner does not leave a running run waiting.

```quint
pure def leadsToEnded(r: Run, later: Run): bool = later.result != Running

pure val fair_runStage = "weak"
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

## Story: Stop paying for stale runs

> As the person paying, I want a run cancelled the moment a newer push
> replaces it, and unchanged stages reused instead of run again, so that I
> pay only for checks that still matter.

### A newer push to the same branch cancels a run that is still running

```quint
pure def canSupersede(r: Run): bool = r.result == Running
pure def supersede(r: Run): Run = { ...r, result: Cancelled }
```

### A stage whose inputs did not change is reused from the cache and bills nothing

It counts as passed, as if it had run.

```quint
pure def canReuseStage(r: Run): bool = r.result == Running
pure def reuseStage(r: Run): Run =
  { ...r, position: r.position + 1, result: resultAt(r.position + 1), reused: r.reused + 1 }

pure def stepReuseIsFree(before: Run, after: Run): bool =
  after.reused > before.reused implies after.billed == before.billed

pure val weight_reuseStage = 3
```

### Seconds are billed only for stages that really ran

The stages that ran are the passed ones that were not reused, and the one
that failed.

```quint
pure def stagesRun(r: Run): int = r.position - r.reused + (if (r.result == Failed) 1 else 0)

pure def alwaysBilledOnlyForWork(r: Run): bool =
  0 <= r.reused and r.reused <= r.position and r.billed >= 0 and (r.billed > 0 implies stagesRun(r) > 0)
```

### What was billed is never taken back

```quint
pure def stepBilledOnlyGrows(before: Run, after: Run): bool = after.billed >= before.billed
```

### A finished run never changes

A passed, failed or cancelled run bills nothing more, and no later push
touches it.

```quint
pure def stepFinishedNeverChanges(before: Run, after: Run): bool =
  before.result != Running implies after == before
```

### A run can be cancelled part way, with stages still to run

```quint
pure def sometimesCancelledPartWay(r: Run): bool = r.result == Cancelled and r.position >= 3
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
