# Chat

One thread of a project's chat, and what runs under it. The project chat is
the coordinator: it starts a thread for each piece of work and manages it,
while the person steers, answers and decides. A thread has at most one agent
at a time; sub-agents and commands are counted, not named. Why:
[PRD, Chat](../product/prd.md#chat).

## Story: Talk to one chat per project

> As a builder, I want one chat per project that plans the work, starts a
> thread for each piece of it and reports back, so that I talk to one place
> and can still open and steer any thread.

The composer is in Plan or Build. In Plan the project chat only plans; in
Build it turns the plan into threads.

On screen the threads are grouped as Needs you (those waiting on me and
those ready for review), Working and Done. That grouping is only how they are
shown: a thread's states are the ones below.

### A thread is not started, working, waiting on me, ready for review or done

It also knows what it waits for, how many agents, sub-agents and commands
run under it, how often it was steered and how often its checks failed,
whether the person stopped its agent, whether its checks passed, whether
the project's composer is in Plan or Build (Build at first), whether the
project allows auto-merge, and whether it was merged, with or without the
person. The person, the project chat, the thread's agent and the platform's
checks act on it.

```quint
type Stage = Unstarted | Working | Waiting | Review | Done
type Need = NoNeed | Question | Approval
type Actor = Person | ProjectChat | Agent | Checks
type Mode = Plan | Build
type Thread = {
  stage: Stage, need: Need, agents: int, subagents: int, commands: int, steers: int, failures: int,
  stopped: bool, checksPassed: bool, mode: Mode, autoMerge: bool, merged: bool, unattended: bool
}

pure val initial: Thread = {
  stage: Unstarted, need: NoNeed, agents: 0, subagents: 0, commands: 0, steers: 0, failures: 0,
  stopped: false, checksPassed: false, mode: Build, autoMerge: false, merged: false, unattended: false
}
```

### Only the person switches the composer between Plan and Build

```quint
pure def canSetMode(t: Thread, by: Actor): bool = by == Person
pure def setMode(t: Thread, m: Mode, by: Actor): Thread = { ...t, mode: m }
```

### In Plan the project chat starts no thread

It only plans; the person can still start one.

```quint
pure def projectChatMayStart(t: Thread): bool = t.mode == Build
```

### The project chat or the person starts a thread, never an agent, and it starts working with one agent

The person starts one from any channel, and the project chat only in Build.
The checks start none either.

```quint
pure def canStartThread(t: Thread, by: Actor): bool =
  t.stage == Unstarted and (by == Person or (by == ProjectChat and projectChatMayStart(t)))
pure def startThread(t: Thread, by: Actor): Thread = { ...t, stage: Working, agents: 1, stopped: false }
```

### The person can steer a thread that is working or ready for review, and it goes back to work

Steering puts an agent on the thread when none is running, and the checks of
what was handed in no longer count. A thread that waits on the person is
steered by answering it, and a done thread is not steered.

```quint
pure def canSteer(t: Thread, by: Actor): bool = by == Person and (t.stage == Working or t.stage == Review)
pure def steer(t: Thread, by: Actor): Thread =
  { ...t, stage: Working, steers: t.steers + 1, checksPassed: false, agents: 1, stopped: false }
```

### A thread is handed in for review only when nothing it started is still running

Only its agent hands it in, so a working thread whose agent was stopped is
not handed in. The agent leaves with it.

```quint
pure def canHandIn(t: Thread, by: Actor): bool =
  by == Agent and t.stage == Working and t.agents > 0 and t.subagents == 0 and t.commands == 0
pure def handIn(t: Thread, by: Actor): Thread = { ...t, stage: Review, agents: 0 }
```

### The person can close a thread without merging it, and everything under it stops

Any thread that was started and is not yet done can be closed, whatever it
waits for.

```quint
pure def canDiscard(t: Thread, by: Actor): bool = by == Person and t.stage != Unstarted and t.stage != Done
pure def discard(t: Thread, by: Actor): Thread =
  { ...t, stage: Done, need: NoNeed, agents: 0, subagents: 0, commands: 0 }
```

### A thread that is done stays done, and a started thread is never unstarted

```quint
pure def stepNeverGoesBack(before: Thread, after: Thread): bool =
  (before.stage == Done implies after.stage == Done) and
  (after.stage == Unstarted implies before.stage == Unstarted)
```

### A thread the person steered can be handed in for review

```quint
pure def sometimesSteeredThenHandedIn(t: Thread): bool = t.stage == Review and t.steers > 0

pure val eval_witness_sometimesSteeredThenHandedIn =
  (("startThread", Person), ("steer", Person), ("handIn", Agent))
```

## Story: See what is running

> As an owner, I want to see every agent, sub-agent and command running
> under a thread, and to stop any of them, so that nothing runs that I did
> not mean to run.

What is running is one list per project, opened from the "N running" button
that every project screen shows while anything runs.

### A thread has one agent at most

A thread has exactly one driver at a time. More workers under it are the
sub-agents its agent started, and work in parallel is separate threads.

```quint
pure def alwaysOneAgentAtMost(t: Thread): bool = t.agents <= 1
```

### The project chat puts an agent back on a working thread whose agent ended by itself, never on one the person stopped

A thread whose agent the person stopped stays without one until the person
steers it.

```quint
pure def canAddAgent(t: Thread, by: Actor): bool =
  t.stage == Working and t.agents == 0 and not(t.stopped) and by == ProjectChat
pure def addAgent(t: Thread, by: Actor): Thread = { ...t, agents: 1 }
```

### Only the agent on a working thread starts sub-agents and commands

```quint
pure def canSpawnSubagent(t: Thread, by: Actor): bool = by == Agent and t.stage == Working and t.agents > 0
pure def spawnSubagent(t: Thread, by: Actor): Thread = { ...t, subagents: t.subagents + 1 }

pure def canRunCommand(t: Thread, by: Actor): bool = by == Agent and t.stage == Working and t.agents > 0
pure def runCommand(t: Thread, by: Actor): Thread = { ...t, commands: t.commands + 1 }
```

### Anything running can be stopped, and stopping the agent stops what it started

Whoever acts on the thread can stop a sub-agent or a command: the person
stops it, or it ends by itself and leaves the count the same way. The agent
is stopped by the person or ends by itself, and the thread records which.

```quint
pure def canStopCommand(t: Thread): bool = t.commands > 0
pure def stopCommand(t: Thread): Thread = { ...t, commands: t.commands - 1 }

pure def canStopSubagent(t: Thread): bool = t.subagents > 0
pure def stopSubagent(t: Thread): Thread = { ...t, subagents: t.subagents - 1 }

pure def canStopAgent(t: Thread, by: Actor): bool = t.agents > 0 and (by == Person or by == Agent)
pure def stopAgent(t: Thread, by: Actor): Thread =
  { ...t, agents: 0, subagents: 0, commands: 0, stopped: by == Person }
```

### A sub-agent or a command runs only under an agent

```quint
pure def alwaysRunsUnderAnAgent(t: Thread): bool = (t.subagents > 0 or t.commands > 0) implies t.agents > 0
```

### Nothing runs under a thread that is not started, ready for review or done

```quint
pure def alwaysOnlyOpenThreadsRun(t: Thread): bool =
  (t.stage == Unstarted or t.stage == Review or t.stage == Done) implies
    (t.agents == 0 and t.subagents == 0 and t.commands == 0)
```

### What is running is never counted below zero

Neither is how often a thread was steered or its checks failed.

```quint
pure def alwaysCountsAreNotNegative(t: Thread): bool =
  t.agents >= 0 and t.subagents >= 0 and t.commands >= 0 and t.steers >= 0 and t.failures >= 0
```

### An agent, a sub-agent and a command can run under one thread at once

```quint
pure def sometimesAllKindsRun(t: Thread): bool = t.agents == 1 and t.subagents >= 1 and t.commands >= 1

pure val eval_witness_sometimesAllKindsRun =
  (("startThread", ProjectChat), ("spawnSubagent", Agent), ("runCommand", Agent))
```

### Everything under a working thread can be stopped while the thread stays open

```quint
pure def sometimesStoppedButOpen(t: Thread): bool = t.stage == Working and t.agents == 0
```

## Story: Decide what waits on me

> As an owner, I want a thread to stop for me only when it has a question it
> cannot answer or needs an approval it may not give itself, and merging to
> be my call, so that I am asked rarely and nothing lands without me unless
> I allowed it.

On screen auto-merge is called "Merge when checks pass", and it is set only in
the project's settings.

### A thread stops only for a question or an approval, and only the person's answer sends it back to work

Only its agent asks. Answering puts an agent on the thread when none is left
running.

```quint
pure def canAsk(t: Thread, what: Need, by: Actor): bool =
  by == Agent and t.stage == Working and t.agents > 0 and what != NoNeed
pure def ask(t: Thread, what: Need, by: Actor): Thread = { ...t, stage: Waiting, need: what }

pure def canAnswer(t: Thread, by: Actor): bool = t.stage == Waiting and by == Person
pure def answer(t: Thread, by: Actor): Thread = { ...t, stage: Working, need: NoNeed, agents: 1, stopped: false }

pure val eval_witness_canAnswer =
  (("startThread", ProjectChat), ("ask", Question, Agent), ("answer", Person))
```

### A waiting thread leaves waiting only by the person's answer or by being closed

```quint
pure def stepOnlyThePersonEndsWaiting(before: Thread, via: str, after: Thread): bool =
  (before.stage == Waiting and after.stage != Waiting) implies (via == "answer" or via == "discard")
```

### A thread waits on the person exactly when it has a question or needs an approval

```quint
pure def alwaysWaitsOnlyForANeed(t: Thread): bool = (t.stage == Waiting) iff (t.need != NoNeed)
```

### Checks pass only on work that was handed in

Only the platform's checks record a result, while the thread is ready for
review: the agent that wrote the change, the project chat and the person
cannot say they passed. Steering the thread discards the result.

```quint
pure def canRecordChecks(t: Thread, by: Actor): bool = t.stage == Review and by == Checks
pure def recordChecks(t: Thread, passed: bool, by: Actor): Thread =
  if (passed) { ...t, checksPassed: true }
  else { ...t, stage: Working, checksPassed: false, agents: 1, stopped: false, failures: t.failures + 1 }

pure def alwaysChecksAreOfHandedInWork(t: Thread): bool = t.checksPassed implies (t.stage == Review or t.stage == Done)
```

### Failing checks send a thread back to work, and an agent starts on it

Nobody has to act: it never stays ready for review with failed checks.

```quint
pure def stepFailingChecksPutAnAgentToWork(before: Thread, after: Thread): bool =
  after.failures > before.failures implies
    (before.stage == Review and after.stage == Working and after.agents == 1 and not(after.checksPassed))
```

### A thread whose checks failed can be handed in again and pass them

```quint
pure def sometimesPassedAfterFailing(t: Thread): bool = t.failures > 0 and t.checksPassed

pure val eval_witness_sometimesPassedAfterFailing =
  (("startThread", ProjectChat), ("handIn", Agent), ("recordChecks", false, Checks),
   ("handIn", Agent), ("recordChecks", true, Checks))
```

### Only the person turns auto-merge on or off

```quint
pure def canSetAutoMerge(t: Thread, by: Actor): bool = by == Person
pure def setAutoMerge(t: Thread, allowed: bool, by: Actor): Thread = { ...t, autoMerge: allowed }
```

### The person merges a thread that is ready for review; the project chat only with auto-merge on and checks passed

```quint
pure def canMergeThread(t: Thread, by: Actor): bool =
  t.stage == Review and (by == Person or (by == ProjectChat and t.autoMerge and t.checksPassed))
pure def mergeThread(t: Thread, by: Actor): Thread =
  { ...t, stage: Done, merged: true, unattended: by != Person }
```

### A thread is merged without the person only from review, with auto-merge on and checks passed

```quint
pure def stepUnattendedMergeWasAllowed(before: Thread, after: Thread): bool =
  (after.unattended and not(before.unattended)) implies
    (before.stage == Review and before.autoMerge and before.checksPassed)
```

### A merged thread is done, and one merged without the person had passing checks

```quint
pure def alwaysUnattendedMergePassedChecks(t: Thread): bool =
  (t.merged implies t.stage == Done) and (t.unattended implies (t.merged and t.checksPassed))
```

### A thread can wait on the person for an approval

```quint
pure def sometimesWaitingForApproval(t: Thread): bool = t.stage == Waiting and t.need == Approval
```

### A thread whose checks pass can merge without the person once auto-merge is on

```quint
pure def sometimesMergedWithoutThePerson(t: Thread): bool = t.unattended

pure val eval_witness_sometimesMergedWithoutThePerson =
  (("setAutoMerge", true, Person), ("startThread", ProjectChat), ("handIn", Agent),
   ("recordChecks", true, Checks), ("mergeThread", ProjectChat))
```

### Merging all ready threads is the person merging, one after another, each thread that is ready for review with checks passed; a thread that cannot merge stays ready for review and the rest are not merged

The person merges them in the order given, in one action. A thread that is
not ready for review, or whose checks have not passed, is left as it is. A
thread cannot merge when its merge does not go through; it and every thread
after it are left as they were.

```quint
type Queued = { thread: Thread, mergesCleanly: bool }
type Batch = { threads: List[Thread], stopped: bool }

pure def canMergeReady(t: Thread, by: Actor): bool = by == Person and t.stage == Review and t.checksPassed
pure def mergeReady(t: Thread, by: Actor): Thread = mergeThread(t, Person)

pure val noneMergedYet: Batch = { threads: List(), stopped: false }

pure def mergeAllReady(queue: List[Queued]): List[Thread] =
  queue.foldl(noneMergedYet, (b, q) =>
    if (b.stopped or not(canMergeReady(q.thread, Person))) { ...b, threads: b.threads.append(q.thread) }
    else if (q.mergesCleanly) { ...b, threads: b.threads.append(mergeReady(q.thread, Person)) }
    else { threads: b.threads.append(q.thread), stopped: true }
  ).threads

pure val readyThread: Thread = { ...initial, stage: Review, checksPassed: true }
pure val queueValues = Set(
  List({ thread: readyThread, mergesCleanly: true }, { thread: initial, mergesCleanly: true },
       { thread: readyThread, mergesCleanly: false }, { thread: readyThread, mergesCleanly: true }),
  List({ thread: readyThread, mergesCleanly: true }, { thread: readyThread, mergesCleanly: true })
)

pure val eval_witness_canMergeReady =
  (("startThread", ProjectChat), ("handIn", Agent), ("recordChecks", true, Checks), ("mergeReady", Person))
```
