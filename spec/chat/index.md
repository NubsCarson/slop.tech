# Chat

One thread of a project's chat, and what runs under it. The project chat is
the coordinator: it starts a thread for each piece of work and manages it,
while the person steers, answers and decides. Agents, sub-agents and commands
are counted, not named. Why: [PRD, Chat](../product/prd.md#chat).

## Story: Talk to one chat per project

> As a builder, I want one chat per project that plans the work, starts a
> thread for each piece of it and reports back, so that I talk to one place
> and can still open and steer any thread.

### A thread is not started, working, waiting on me, ready for review or done

It also knows what it waits for, how many agents, sub-agents and commands
run under it, how often it was steered, whether its checks passed, whether
the project allows auto-merge, and whether it was merged, with or without
the person. The person, the project chat and the thread's agents act on it.

```quint
type Stage = Unstarted | Working | Waiting | Review | Done
type Need = NoNeed | Question | Approval
type Actor = Person | ProjectChat | Agent
type Thread = {
  stage: Stage, need: Need, agents: int, subagents: int, commands: int, steers: int,
  checksPassed: bool, autoMerge: bool, merged: bool, unattended: bool
}

pure val initial: Thread = {
  stage: Unstarted, need: NoNeed, agents: 0, subagents: 0, commands: 0, steers: 0,
  checksPassed: false, autoMerge: false, merged: false, unattended: false
}
```

### Only the project chat starts a thread, and it starts working with one agent

```quint
pure def canStartThread(t: Thread, by: Actor): bool = t.stage == Unstarted and by == ProjectChat
pure def startThread(t: Thread, by: Actor): Thread = { ...t, stage: Working, agents: 1 }
```

### The person can steer a thread that is working or ready for review, and it goes back to work

Steering wakes an agent when none is running, and the checks of what was
handed in no longer count.

```quint
pure def atLeastOne(n: int): int = if (n > 0) n else 1

pure def canSteer(t: Thread, by: Actor): bool =
  by == Person and (t.stage == Working or t.stage == Review)
pure def steer(t: Thread, by: Actor): Thread =
  { ...t, stage: Working, steers: t.steers + 1, checksPassed: false, agents: atLeastOne(t.agents) }
```

### A thread is handed in for review only when nothing it started is still running

Its agents leave with it.

```quint
pure def canHandIn(t: Thread): bool =
  t.stage == Working and t.agents > 0 and t.subagents == 0 and t.commands == 0
pure def handIn(t: Thread): Thread = { ...t, stage: Review, agents: 0 }
```

### The person can close a thread without merging it, and everything under it stops

```quint
pure def canDiscard(t: Thread, by: Actor): bool =
  by == Person and t.stage != Unstarted and t.stage != Done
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
  (("startThread", ProjectChat), ("steer", Person), ("handIn", Agent))
```

## Story: See what is running

> As an owner, I want to see every agent, sub-agent and command running
> under a thread, and to stop any of them, so that nothing runs that I did
> not mean to run.

### The project chat can put another agent on a thread that is working

```quint
pure def canAddAgent(t: Thread, by: Actor): bool = t.stage == Working and by == ProjectChat
pure def addAgent(t: Thread, by: Actor): Thread = { ...t, agents: t.agents + 1 }
```

### An agent on a working thread starts sub-agents and commands

```quint
pure def canSpawnSubagent(t: Thread): bool = t.stage == Working and t.agents > 0
pure def spawnSubagent(t: Thread): Thread = { ...t, subagents: t.subagents + 1 }

pure def canRunCommand(t: Thread): bool = t.stage == Working and t.agents > 0
pure def runCommand(t: Thread): Thread = { ...t, commands: t.commands + 1 }
```

### Anything running can be stopped, and stopping the last agent stops what it started

A command or sub-agent that ends by itself leaves the count the same way.

```quint
pure def canStopCommand(t: Thread): bool = t.commands > 0
pure def stopCommand(t: Thread): Thread = { ...t, commands: t.commands - 1 }

pure def canStopSubagent(t: Thread): bool = t.subagents > 0
pure def stopSubagent(t: Thread): Thread = { ...t, subagents: t.subagents - 1 }

pure def canStopAgent(t: Thread): bool = t.agents > 0
pure def stopAgent(t: Thread): Thread =
  if (t.agents > 1) { ...t, agents: t.agents - 1 }
  else { ...t, agents: 0, subagents: 0, commands: 0 }
```

### A sub-agent or a command runs only under an agent

```quint
pure def alwaysRunsUnderAnAgent(t: Thread): bool =
  (t.subagents > 0 or t.commands > 0) implies t.agents > 0
```

### Nothing runs under a thread that is not started, ready for review or done

```quint
pure def alwaysOnlyOpenThreadsRun(t: Thread): bool =
  (t.stage == Unstarted or t.stage == Review or t.stage == Done) implies
    (t.agents == 0 and t.subagents == 0 and t.commands == 0)
```

### What is running is never counted below zero

```quint
pure def alwaysCountsAreNotNegative(t: Thread): bool =
  t.agents >= 0 and t.subagents >= 0 and t.commands >= 0 and t.steers >= 0
```

### Two agents, a sub-agent and a command can run under one thread at once

```quint
pure def sometimesAllKindsRun(t: Thread): bool =
  t.agents >= 2 and t.subagents >= 1 and t.commands >= 1

pure val eval_witness_sometimesAllKindsRun =
  (("startThread", ProjectChat), ("addAgent", ProjectChat), ("spawnSubagent", Agent), ("runCommand", Agent))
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

### A thread stops only for a question or an approval, and only the person's answer sends it back to work

```quint
pure def canAsk(t: Thread, what: Need): bool =
  t.stage == Working and t.agents > 0 and what != NoNeed
pure def ask(t: Thread, what: Need): Thread = { ...t, stage: Waiting, need: what }

pure def canAnswer(t: Thread, by: Actor): bool = t.stage == Waiting and by == Person
pure def answer(t: Thread, by: Actor): Thread =
  { ...t, stage: Working, need: NoNeed, agents: atLeastOne(t.agents) }

pure val eval_witness_canAnswer =
  (("startThread", ProjectChat), ("ask", Question, Agent), ("answer", Person))
```

### A thread waits on the person exactly when it has a question or needs an approval

```quint
pure def alwaysWaitsOnlyForANeed(t: Thread): bool = (t.stage == Waiting) iff (t.need != NoNeed)
```

### Checks pass only on work that was handed in

They are recorded while the thread is ready for review, and steering the
thread discards the result.

```quint
pure def canRecordChecks(t: Thread): bool = t.stage == Review
pure def recordChecks(t: Thread, passed: bool): Thread = { ...t, checksPassed: passed }

pure def alwaysChecksAreOfHandedInWork(t: Thread): bool =
  t.checksPassed implies (t.stage == Review or t.stage == Done)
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
   ("recordChecks", true, Agent), ("mergeThread", ProjectChat))
```
