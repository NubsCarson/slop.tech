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

### A goal counts its tasks as blocked, ready, running, retrying, waiting on me, merged or dropped

A blocked task depends on one that is not merged yet. A goal is a draft
until it is planned, then runs until it is done or stopped. It also counts
the branches its tasks were given and knows whether its result was checked.
The person and the chat act on it.

```quint
type Phase = Draft | Running | Stopped | Done
type Attempt = First | Second
type Actor = Person | Chat
type Goal = {
  phase: Phase, blocked: int, ready: int, running: int, retrying: int, waiting: int,
  merged: int, dropped: int, branches: int, checked: bool
}

pure val initial: Goal = {
  phase: Draft, blocked: 0, ready: 0, running: 0, retrying: 0, waiting: 0,
  merged: 0, dropped: 0, branches: 0, checked: false
}

pure def active(g: Goal): int = g.running + g.retrying
pure def ahead(g: Goal): int = g.ready + g.running + g.retrying + g.waiting
pure def unfinished(g: Goal): int = g.blocked + ahead(g)
pure def total(g: Goal): int = unfinished(g) + g.merged + g.dropped
```

### Planning splits a goal that had no tasks into tasks, at least one of which can start at once

```quint
pure val tasksValues = Set(0, 1, 2, 3, 12)
pure val startableValues = Set(0, 1, 2, 12)

pure def canPlanGoal(g: Goal, tasks: int, startable: int): bool =
  g.phase == Draft and 0 < startable and startable <= tasks
pure def planGoal(g: Goal, tasks: int, startable: int): Goal =
  { ...g, phase: Running, blocked: tasks - startable, ready: startable }

pure def alwaysUnplannedIsEmpty(g: Goal): bool =
  g.phase == Draft implies (total(g) == 0 and g.branches == 0)
```

### A failed task is retried once, then waits on me until I send it back for another try

The retry keeps the task's place among those running. Sending a waiting task
back needs room under the parallel limit.

```quint
pure def attempting(attempt: Attempt, g: Goal): int =
  if (attempt == First) g.running else g.retrying

pure def canFailTask(g: Goal, attempt: Attempt): bool =
  g.phase == Running and attempting(attempt, g) > 0
pure def failTask(g: Goal, attempt: Attempt): Goal =
  if (attempt == First) { ...g, running: g.running - 1, retrying: g.retrying + 1 }
  else { ...g, retrying: g.retrying - 1, waiting: g.waiting + 1 }

pure def canRetryTask(g: Goal, by: Actor): bool =
  g.phase == Running and g.waiting > 0 and by == Person and active(g) < parallelLimit
pure def retryTask(g: Goal, by: Actor): Goal =
  { ...g, waiting: g.waiting - 1, retrying: g.retrying + 1 }

pure val eval_witness_canRetryTask =
  (("planGoal", 1, 1, Chat), ("dispatch", Chat), ("failTask", First, Chat),
   ("failTask", Second, Chat), ("retryTask", Person))
```

### Merging a task, or my dropping one that waits on me, releases the tasks that depended on it

When the task was the last one ahead of those blocked, it releases at least
one of them: dependencies never form a circle.

```quint
pure def releases(unblocks: int, g: Goal): bool =
  0 <= unblocks and unblocks <= g.blocked and
  ((g.blocked > 0 and ahead(g) == 1) implies unblocks > 0)

pure def canMergeTask(g: Goal, attempt: Attempt, unblocks: int): bool =
  g.phase == Running and attempting(attempt, g) > 0 and releases(unblocks, g)
pure def mergeTask(g: Goal, attempt: Attempt, unblocks: int): Goal =
  val freed = { ...g, merged: g.merged + 1, blocked: g.blocked - unblocks, ready: g.ready + unblocks }
  if (attempt == First) { ...freed, running: g.running - 1 }
  else { ...freed, retrying: g.retrying - 1 }

pure def canDropTask(g: Goal, unblocks: int, by: Actor): bool =
  g.phase == Running and g.waiting > 0 and by == Person and releases(unblocks, g)
pure def dropTask(g: Goal, unblocks: int, by: Actor): Goal =
  { ...g, waiting: g.waiting - 1, dropped: g.dropped + 1,
    blocked: g.blocked - unblocks, ready: g.ready + unblocks }
```

### A goal is done only when no task is left and the checks pass on the result

When the checks fail the goal runs on: the chat adds a task to fix what
they found. A task can be added at any time while the goal runs, and it
is ready at once.

```quint
pure def canFinishGoal(g: Goal, passed: bool): bool =
  g.phase == Running and unfinished(g) == 0 and passed
pure def finishGoal(g: Goal, passed: bool): Goal = { ...g, phase: Done, checked: true }

pure def canAddTask(g: Goal): bool = g.phase == Running
pure def addTask(g: Goal): Goal = { ...g, ready: g.ready + 1 }

pure def alwaysDoneIsCheckedAndEmpty(g: Goal): bool =
  g.phase == Done implies (g.checked and unfinished(g) == 0)
```

### While a goal runs, a blocked task has another ahead of it that is ready, running or waiting on me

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
  g.waiting >= 0 and g.merged >= 0 and g.dropped >= 0 and g.branches >= 0
```

### A goal can finish with one task merged and another dropped

```quint
pure def sometimesDoneWithADrop(g: Goal): bool =
  g.phase == Done and g.merged > 0 and g.dropped > 0

pure val eval_witness_sometimesDoneWithADrop =
  (("planGoal", 2, 2, Chat), ("dispatch", Chat), ("failTask", First, Chat),
   ("failTask", Second, Chat), ("dropTask", 0, Person), ("mergeTask", First, 0, Chat),
   ("finishGoal", true, Chat))
```

## Story: Work in parallel, always

> As a builder, I want every task that can start to start at once, each on
> its own branch and in its own container, so that a goal takes as long as
> its longest chain of tasks and not the sum of them.

### At most 8 tasks of a goal run at once

```quint
pure val parallelLimit = 8

pure def alwaysWithinParallelLimit(g: Goal): bool = active(g) <= parallelLimit
```

### Every ready task starts at once, up to the parallel limit

Each task that starts is given a branch.

```quint
pure def atMost(a: int, b: int): int = if (a < b) a else b

pure def canDispatch(g: Goal): bool =
  g.phase == Running and g.ready > 0 and active(g) < parallelLimit
pure def dispatch(g: Goal): Goal =
  val starting = atMost(g.ready, parallelLimit - active(g))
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
  g.branches == g.running + g.retrying + g.waiting + g.merged + g.dropped
```

### Only I stop a goal, and its running tasks stop and wait on me

A stopped goal runs nothing again.

```quint
pure def canStopGoal(g: Goal, by: Actor): bool = g.phase == Running and by == Person
pure def stopGoal(g: Goal, by: Actor): Goal =
  { ...g, phase: Stopped, waiting: g.waiting + active(g), running: 0, retrying: 0 }

pure def alwaysStoppedRunsNothing(g: Goal): bool = g.phase == Stopped implies active(g) == 0
```

### No branch is deleted, whether the goal runs, is stopped or finishes

```quint
pure def stepBranchesAreKept(before: Goal, after: Goal): bool = after.branches >= before.branches
```

### Tasks can wait for a place when eight are already running

```quint
pure def sometimesAtTheLimit(g: Goal): bool = active(g) == parallelLimit and g.ready > 0

pure val eval_witness_sometimesAtTheLimit = (("planGoal", 12, 12, Chat), ("dispatch", Chat))
```

### A stopped goal keeps the branches of the tasks it stopped

```quint
pure def sometimesStoppedWithBranches(g: Goal): bool =
  g.phase == Stopped and g.branches > 0 and g.waiting > 0

pure val eval_witness_sometimesStoppedWithBranches =
  (("planGoal", 2, 2, Chat), ("dispatch", Chat), ("stopGoal", Person))
```
