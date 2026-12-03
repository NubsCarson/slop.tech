# Goals and swarm

One goal, as the chat works it: the goal is split into tasks, and the tasks
are counted by where they stand, never listed. A task that is running holds
one thread, one branch and one container. Why:
[PRD, Goals and swarm](../product/prd.md#goals-and-swarm).

## Story: Give a goal and let it run

> As a builder, I want to state a goal once and have the chat split it into
> tasks, run them, retry what fails and finish only when the result passes
> its checks, so that I come back to finished work or a short list of
> decisions.

### A goal counts its tasks as blocked, ready, running, retrying, ready for review, waiting on me, stopped, merged or dropped

A blocked task depends on one that is neither merged nor dropped yet. A goal
is a draft until it is planned, then runs until it is done or stopped. It
knows its project's parallel limit, how many places the rest of the project
holds, whether the project allows auto-merge, how many of its tasks ready
for review passed their checks and whether its result passed the checks, and
counts the branches its tasks were given. The person, the chat, the
platform's checks and VibeCloud act on it.

```quint
type Phase = Draft | Running | Stopped | Done
type Attempt = First | Second
type Actor = Person | Chat | Checks | VibeCloud
type Goal = {
  phase: Phase, limit: int, elsewhere: int, autoMerge: bool, blocked: int, ready: int,
  running: int, retrying: int, review: int, reviewPassed: int, waiting: int, stopped: int,
  merged: int, dropped: int, branches: int, checked: bool
}

pure val initial: Goal = {
  phase: Draft, limit: defaultLimit, elsewhere: 0, autoMerge: false, blocked: 0, ready: 0,
  running: 0, retrying: 0, review: 0, reviewPassed: 0, waiting: 0, stopped: 0,
  merged: 0, dropped: 0, branches: 0, checked: false
}

pure def active(g: Goal): int = g.running + g.retrying
pure def ahead(g: Goal): int = g.ready + active(g) + g.review + g.waiting
pure def unfinished(g: Goal): int = g.blocked + ahead(g)
pure def total(g: Goal): int = unfinished(g) + g.stopped + g.merged + g.dropped
```

### Planning splits a goal that had no tasks into tasks, at least one of which can start at once

Planning gives the goal its project's parallel limit, at least one, which
it keeps. Until then it has no task and no branch, and holds no place.

```quint
pure val tasksValues = Set(0, 1, 2, 3, 12)
pure val startableValues = Set(0, 1, 2, 12)
pure val limitValues = Set(0, 1, 2, 8)

pure def canPlanGoal(g: Goal, tasks: int, startable: int, limit: int): bool =
  g.phase == Draft and 0 < startable and startable <= tasks and limit >= 1
pure def planGoal(g: Goal, tasks: int, startable: int, limit: int): Goal =
  { ...g, phase: Running, limit: limit, blocked: tasks - startable, ready: startable }

pure def alwaysUnplannedIsEmpty(g: Goal): bool =
  g.phase == Draft implies (total(g) == 0 and g.branches == 0 and g.elsewhere == 0)
```

### A failed task is retried once, then waits on me until I send it back for another try

A task fails when its agent ends without handing it in. The retry keeps the
task's place among those running. Sending a waiting task back needs a free
place under the parallel limit.

```quint
pure def attempting(attempt: Attempt, g: Goal): int =
  if (attempt == First) g.running else g.retrying

pure def canFailTask(g: Goal, attempt: Attempt): bool =
  g.phase == Running and attempting(attempt, g) > 0
pure def failTask(g: Goal, attempt: Attempt): Goal =
  if (attempt == First) { ...g, running: g.running - 1, retrying: g.retrying + 1 }
  else { ...g, retrying: g.retrying - 1, waiting: g.waiting + 1 }

pure def canRetryTask(g: Goal, by: Actor): bool =
  g.phase == Running and g.waiting > 0 and by == Person and room(g) > 0
pure def retryTask(g: Goal, by: Actor): Goal =
  { ...g, waiting: g.waiting - 1, retrying: g.retrying + 1 }

pure val eval_witness_canRetryTask =
  (("planGoal", 1, 1, 8, Chat), ("dispatch", Chat), ("failTask", First, Chat),
   ("failTask", Second, Chat), ("retryTask", Person))
```

### A task whose work is finished is handed in for review and gives up its place

```quint
pure def canHandIn(g: Goal, attempt: Attempt): bool =
  g.phase == Running and attempting(attempt, g) > 0
pure def handIn(g: Goal, attempt: Attempt): Goal =
  if (attempt == First) { ...g, running: g.running - 1, review: g.review + 1 }
  else { ...g, retrying: g.retrying - 1, review: g.review + 1 }
```

### Failing checks send a task ready for review back to running when a place is free, and are not a failure

Only the platform's checks say that a task ready for review failed them, and
only of one that has not passed them. The task takes a place under the
parallel limit again, as a running task on its first attempt, so a failure
after it is still retried once. While no place is free it stays ready for
review until one is.

```quint
pure def canReopen(g: Goal, by: Actor): bool =
  g.phase == Running and g.review > g.reviewPassed and room(g) > 0 and by == Checks
pure def reopen(g: Goal, by: Actor): Goal = { ...g, review: g.review - 1, running: g.running + 1 }

pure val eval_witness_canReopen =
  (("planGoal", 1, 1, 8, Chat), ("dispatch", Chat), ("handIn", First, Chat), ("reopen", Checks))
```

### I merge a task that is ready for review; the chat only with auto-merge on and the task's checks passed

Only I turn auto-merge on or off. Only the platform's checks say that a task
ready for review passed them, and no more tasks passed than are ready for
review. I can still merge after stopping the goal; the chat cannot.

```quint
pure def canSetAutoMerge(g: Goal, by: Actor): bool = by == Person
pure def setAutoMerge(g: Goal, allowed: bool, by: Actor): Goal = { ...g, autoMerge: allowed }

pure def canPassTask(g: Goal, by: Actor): bool =
  g.phase == Running and g.review > g.reviewPassed and by == Checks
pure def passTask(g: Goal, by: Actor): Goal = { ...g, reviewPassed: g.reviewPassed + 1 }

pure def canMergeTask(g: Goal, unblocks: int, checked: bool, by: Actor): bool =
  (g.phase == Running or (g.phase == Stopped and by == Person)) and
  (if (checked) g.reviewPassed > 0 else g.review > g.reviewPassed) and releases(unblocks, g) and
  (by == Person or (by == Chat and g.autoMerge and checked))
pure def mergeTask(g: Goal, unblocks: int, checked: bool, by: Actor): Goal =
  { ...g, review: g.review - 1, merged: g.merged + 1,
    reviewPassed: if (checked) g.reviewPassed - 1 else g.reviewPassed,
    blocked: g.blocked - unblocks, ready: g.ready + unblocks }

pure def alwaysPassedAreReadyForReview(g: Goal): bool =
  0 <= g.reviewPassed and g.reviewPassed <= g.review
```

### Merging a task, or my dropping one that waits on me or is ready for review, releases the tasks that depended on it

Dropping a task is my decision that the goal goes on without it, so the
tasks that depended on it stop waiting for it. When the task was the last
one ahead of those blocked, it releases at least one of them: dependencies
never form a circle.

```quint
type Mine = Failed | HandedIn
pure def releases(unblocks: int, g: Goal): bool =
  0 <= unblocks and unblocks <= g.blocked and
  ((g.blocked > 0 and ahead(g) == 1) implies unblocks > 0)
pure def mineOf(which: Mine, g: Goal): int = if (which == Failed) g.waiting else g.review

pure def canDropTask(g: Goal, which: Mine, unblocks: int, by: Actor): bool =
  (g.phase == Running or g.phase == Stopped) and mineOf(which, g) > 0 and by == Person and releases(unblocks, g)
pure def dropTask(g: Goal, which: Mine, unblocks: int, by: Actor): Goal =
  val freed = { ...g, dropped: g.dropped + 1, blocked: g.blocked - unblocks, ready: g.ready + unblocks }
  if (which == Failed) { ...freed, waiting: g.waiting - 1 }
  else { ...freed, review: g.review - 1, reviewPassed: atMost(g.reviewPassed, g.review - 1) }
```

### A goal is done only when no task is left and the checks pass on the result

```quint
pure def canFinishGoal(g: Goal): bool =
  g.phase == Running and unfinished(g) == 0 and g.checked
pure def finishGoal(g: Goal): Goal = { ...g, phase: Done }

pure def alwaysDoneIsCheckedAndEmpty(g: Goal): bool =
  g.phase == Done implies (g.checked and unfinished(g) == 0)
```

### The checks run on the result once no task is left, and adding a task discards what they said

When the checks fail the goal runs on: the chat adds a task to fix what
they found, and the checks run again on the new result. Only the chat adds
a task, at any time while the goal runs, and the task is ready at once.
Only the platform's checks say what they found.

```quint
pure def canRecordChecks(g: Goal, by: Actor): bool =
  g.phase == Running and unfinished(g) == 0 and by == Checks
pure def recordChecks(g: Goal, passed: bool, by: Actor): Goal = { ...g, checked: passed }

pure def canAddTask(g: Goal, by: Actor): bool = g.phase == Running and by == Chat
pure def addTask(g: Goal, by: Actor): Goal = { ...g, ready: g.ready + 1, checked: false }

pure def alwaysChecksAreOfTheFinalResult(g: Goal): bool =
  g.checked implies (g.phase != Draft and unfinished(g) == 0)
```

### While a goal runs, a blocked task has another ahead of it that is ready, running, ready for review or waiting on me

```quint
pure def alwaysNeverStuck(g: Goal): bool =
  (g.phase == Running and g.blocked > 0) implies ahead(g) > 0
```

### No task is lost: a merged or dropped task stays so, and no count is negative

```quint
pure def stepTasksAreKept(before: Goal, after: Goal): bool =
  total(after) >= total(before) and after.merged >= before.merged and after.dropped >= before.dropped

pure def alwaysCountsAreNotNegative(g: Goal): bool =
  g.blocked >= 0 and g.ready >= 0 and g.running >= 0 and g.retrying >= 0 and
  g.review >= 0 and g.waiting >= 0 and g.stopped >= 0 and g.merged >= 0 and
  g.dropped >= 0 and g.branches >= 0 and g.elsewhere >= 0
```

### A goal can finish with one task merged and another dropped

```quint
pure def sometimesDoneWithADrop(g: Goal): bool =
  g.phase == Done and g.merged > 0 and g.dropped > 0

pure val eval_witness_sometimesDoneWithADrop =
  (("planGoal", 2, 2, 8, Chat), ("dispatch", Chat), ("failTask", First, Chat),
   ("failTask", Second, Chat), ("dropTask", Failed, 0, Person), ("handIn", First, Chat),
   ("mergeTask", 0, false, Person), ("recordChecks", true, Checks), ("finishGoal", Chat))
```

### A goal whose tasks depend on one another can finish, the chat merging what auto-merge allows

```quint
pure def sometimesChainFinished(g: Goal): bool =
  g.phase == Done and g.merged == 3 and g.dropped == 0 and g.branches == 3 and g.autoMerge

pure val eval_witness_sometimesChainFinished =
  (("planGoal", 3, 1, 8, Chat), ("setAutoMerge", true, Person),
   ("dispatch", Chat), ("handIn", First, Chat), ("passTask", Checks), ("mergeTask", 1, true, Chat),
   ("dispatch", Chat), ("handIn", First, Chat), ("passTask", Checks), ("mergeTask", 1, true, Chat),
   ("dispatch", Chat), ("handIn", First, Chat), ("mergeTask", 0, false, Person),
   ("recordChecks", true, Checks), ("finishGoal", Chat))
```

## Story: Work in parallel, always

> As a builder, I want every task that can start to start at once, each on
> its own branch and in its own container, so that a goal takes as long as
> its longest chain of tasks and not the sum of them.

### A project never runs more tasks at once than its parallel limit, 8 unless the project sets another

The limit is the project's, not the goal's: the tasks the rest of the
project runs, under its other goals and threads, hold places too. A task
that is ready for review holds none.

```quint
pure val defaultLimit = 8
pure def room(g: Goal): int = g.limit - active(g) - g.elsewhere

pure def alwaysWithinParallelLimit(g: Goal): bool =
  g.limit >= 1 and active(g) + g.elsewhere <= g.limit
```

### VibeCloud tells a running goal how many places the rest of its project holds, never more than are free

```quint
pure def canProjectRuns(g: Goal, elsewhere: int, by: Actor): bool =
  g.phase == Running and by == VibeCloud and 0 <= elsewhere and active(g) + elsewhere <= g.limit
pure def projectRuns(g: Goal, elsewhere: int, by: Actor): Goal = { ...g, elsewhere: elsewhere }
```

### Every ready task starts at once, up to the places that are free

Each task that starts is given a branch.

```quint
pure def atMost(a: int, b: int): int = if (a < b) a else b

pure def canDispatch(g: Goal): bool = g.phase == Running and g.ready > 0 and room(g) > 0
pure def dispatch(g: Goal): Goal =
  val starting = atMost(g.ready, room(g))
  { ...g, ready: g.ready - starting, running: g.running + starting, branches: g.branches + starting }
```

### A ready task does not wait while there is room for it

```quint
pure def leadsToStartedWhileRoom(g: Goal, later: Goal): bool =
  canDispatch(g) implies not(canDispatch(later))

pure val fair_dispatch = "weak"
```

### Every task that has started has a branch of its own

```quint
pure def alwaysOneBranchPerStartedTask(g: Goal): bool =
  g.branches == active(g) + g.review + g.waiting + g.stopped + g.merged + g.dropped
```

### Only I stop a goal, and its running tasks stop and keep their branches

A stopped goal runs nothing again, and only a stopped goal has stopped
tasks. Its other tasks stay where they stood: none is sent back, and I can
still merge or drop those ready for review or waiting on me.

```quint
pure def canStopGoal(g: Goal, by: Actor): bool = g.phase == Running and by == Person
pure def stopGoal(g: Goal, by: Actor): Goal =
  { ...g, phase: Stopped, stopped: g.stopped + active(g), running: 0, retrying: 0 }

pure def alwaysStoppedRunsNothing(g: Goal): bool =
  if (g.phase == Stopped) active(g) == 0 else g.stopped == 0
```

### No branch is deleted, whether the goal runs, is stopped or finishes

```quint
pure def stepBranchesAreKept(before: Goal, after: Goal): bool = after.branches >= before.branches
```

### Tasks can wait for a place when eight are already running

```quint
pure def sometimesAtTheLimit(g: Goal): bool =
  g.limit == defaultLimit and active(g) == g.limit and g.ready > 0

pure val eval_witness_sometimesAtTheLimit = (("planGoal", 12, 12, 8, Chat), ("dispatch", Chat))
```

### Under a lower limit, tasks can wait while the goal and the rest of the project hold every place

```quint
pure def sometimesProjectIsFull(g: Goal): bool =
  g.limit < defaultLimit and g.elsewhere > 0 and active(g) > 0 and room(g) == 0 and g.ready > 0

pure val eval_witness_sometimesProjectIsFull =
  (("planGoal", 3, 3, 2, Chat), ("projectRuns", 1, VibeCloud), ("dispatch", Chat))
```

### A stopped goal keeps the branches of the tasks it stopped

```quint
pure def sometimesStoppedWithBranches(g: Goal): bool =
  g.phase == Stopped and g.branches > 0 and g.stopped == g.branches

pure val eval_witness_sometimesStoppedWithBranches =
  (("planGoal", 2, 2, 8, Chat), ("dispatch", Chat), ("stopGoal", Person))
```

### I can still merge a finished task after stopping its goal

```quint
pure def sometimesMergedAfterStop(g: Goal): bool = g.phase == Stopped and g.merged > 0

pure val eval_witness_sometimesMergedAfterStop =
  (("planGoal", 2, 2, 8, Chat), ("dispatch", Chat), ("handIn", First, Chat),
   ("stopGoal", Person), ("mergeTask", 0, false, Person))
```
