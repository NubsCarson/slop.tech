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
Build it turns the plan into threads. `/goal` and `/swarm` are accepted in
Build and change nothing.

On screen the threads are grouped as Needs you (those waiting on me and
those ready for review), Working and Done. That grouping is only how they are
shown: a thread's states are the ones below.

### A thread is not started, working, waiting on me, ready for review or done

It also knows what it waits for, how many agents, sub-agents and commands
run under it, how often it was steered and how often its checks failed,
whether the person stopped its agent, whether its checks passed, whether
the project's composer is in Plan or Build (Build at first), whether the
project allows auto-merge, whether the project is paused at its cap,
whether its merge conflicted with main (on screen, Can't merge), and whether
it was merged, with or without the person. The person, the project chat, the
thread's agent and the platform's checks act on it.

```quint
type Stage = Unstarted | Working | Waiting | Review | Done
type Need = NoNeed | Question | Approval
type Actor = Person | ProjectChat | Agent | Checks
type Mode = Plan | Build
type Thread = {
  stage: Stage, need: Need, agents: int, subagents: int, commands: int, steers: int, failures: int,
  stopped: bool, checksPassed: bool, mode: Mode, autoMerge: bool, merged: bool, unattended: bool,
  paused: bool, cantMerge: bool
}

pure val initial: Thread = {
  stage: Unstarted, need: NoNeed, agents: 0, subagents: 0, commands: 0, steers: 0, failures: 0,
  stopped: false, checksPassed: false, mode: Build, autoMerge: false, merged: false, unattended: false,
  paused: false, cantMerge: false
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
The checks start none either. No thread starts while the project is paused at
its cap.

```quint
pure def canStartThread(t: Thread, by: Actor): bool =
  t.stage == Unstarted and mayStartWork(t) and
    (by == Person or (by == ProjectChat and projectChatMayStart(t)))
pure def startThread(t: Thread, by: Actor): Thread = { ...t, stage: Working, agents: 1, stopped: false }
```

### The person can steer a thread that is working or ready for review, and it goes back to work

Steering puts an agent on the thread when none is running, and the checks of
what was handed in no longer count. A thread that waits on the person is
steered by answering it, and a done thread is not steered. Nobody steers while
the project is paused at its cap.

```quint
pure def canSteer(t: Thread, by: Actor): bool =
  by == Person and (t.stage == Working or t.stage == Review) and mayStartWork(t)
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
steers it, and none is put back while the project is paused at its cap.

```quint
pure def canAddAgent(t: Thread, by: Actor): bool =
  t.stage == Working and t.agents == 0 and not(t.stopped) and by == ProjectChat and mayStartWork(t)
pure def addAgent(t: Thread, by: Actor): Thread = { ...t, agents: 1 }
```

### Only the agent on a working thread starts sub-agents and commands

It starts none while the project is paused at its cap.

```quint
pure def canSpawnSubagent(t: Thread, by: Actor): bool =
  by == Agent and t.stage == Working and t.agents > 0 and mayStartWork(t)
pure def spawnSubagent(t: Thread, by: Actor): Thread = { ...t, subagents: t.subagents + 1 }

pure def canRunCommand(t: Thread, by: Actor): bool =
  by == Agent and t.stage == Working and t.agents > 0 and mayStartWork(t)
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
the project's settings. While the project is paused at its cap, a waiting
thread shows one action, top up or raise the cap
([Billing](../billing/index.md#story-never-be-surprised-by-a-bill)).

### A thread stops only for a question or an approval, and only the person's answer sends it back to work

Only its agent asks. Answering puts an agent on the thread when none is left
running, so the person answers only once the project is no longer paused at
its cap.

```quint
pure def canAsk(t: Thread, what: Need, by: Actor): bool =
  by == Agent and t.stage == Working and t.agents > 0 and what != NoNeed
pure def ask(t: Thread, what: Need, by: Actor): Thread = { ...t, stage: Waiting, need: what }

pure def canAnswer(t: Thread, by: Actor): bool = t.stage == Waiting and by == Person and mayStartWork(t)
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
cannot say they passed. Steering the thread discards the result. Checks are
builds, so none reports while the project is paused at its cap.

```quint
pure def canRecordChecks(t: Thread, by: Actor): bool = t.stage == Review and by == Checks and mayStartWork(t)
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

### While the project is paused at its cap nothing new starts under its threads

The platform pauses the project when its spend reaches its cap and resumes it
when the cap is raised or the wallet topped up
([Billing](../billing/index.md#a-projects-builds-and-previews-are-paused-exactly-when-its-own-spend-has-reached-its-own-cap-or-everyones-are)).
While it is paused no thread starts, no agent, sub-agent or command starts, no
checks report, and nobody steers or answers a thread. What already runs may
go on, and anything can still be stopped, closed, handed in or merged.

```quint
pure def mayStartWork(t: Thread): bool = not(t.paused)
pure def canSetPaused(t: Thread, paused: bool): bool = paused != t.paused
pure def setPaused(t: Thread, paused: bool): Thread = { ...t, paused: paused }
```

### Merging is not spending, so a project paused at its cap still merges

The person merges a thread by hand or with Merge all ready, and the project
chat merges one with auto-merge, whether or not the project is paused: a
merge starts nothing new.

```quint
pure def sometimesMergedByHandWhilePaused(t: Thread): bool = t.paused and t.merged and not(t.unattended)
pure def sometimesMergedWithoutThePersonWhilePaused(t: Thread): bool = t.paused and t.unattended

pure val eval_witness_sometimesMergedByHandWhilePaused =
  (("startThread", Person), ("handIn", Agent), ("recordChecks", true, Checks),
   ("setPaused", true, Person), ("mergeReady", Person))
pure val eval_witness_sometimesMergedWithoutThePersonWhilePaused =
  (("setAutoMerge", true, Person), ("startThread", ProjectChat), ("handIn", Agent),
   ("recordChecks", true, Checks), ("setPaused", true, Person), ("mergeThread", ProjectChat))
```

### The person merges a thread that is ready for review; the project chat only with auto-merge on and checks passed

An approved production deploy of the thread's checked version counts as the
person's merge: the deploy merges the thread first
([Hosting](../hosting/index.md#a-deploy-to-production-merges-its-thread-to-main-first-and-production-then-runs-main)),
and a deploy that fails merges nothing
([Hosting](../hosting/index.md#a-deploy-to-production-that-fails-leaves-production-on-the-version-it-ran-and-its-database-as-it-was-and-spends-its-approval)).
In a project mirrored to GitHub the merge is made on the thread's pull request
there, where the project is reviewed
([Projects](../projects/index.md#a-builder-turns-the-mirror-to-their-own-github-on-and-off-and-a-mirrored-project-is-reviewed-there));
who may merge, and when, is the same. A thread marked Can't merge is not
merged until its agent has rebased it
([below](#a-thread-whose-merge-conflicts-with-main-stays-ready-for-review-marked-cant-merge-until-its-agent-rebases-it-on-request)).

```quint
pure def canMergeThread(t: Thread, by: Actor): bool =
  t.stage == Review and not(t.cantMerge) and (by == Person or (by == ProjectChat and t.autoMerge and t.checksPassed))
pure def mergeThread(t: Thread, by: Actor): Thread =
  { ...t, stage: Done, merged: true, unattended: by != Person }
```

### A thread whose merge conflicts with main stays ready for review, marked Can't merge, until its agent rebases it on request

A merge does not go through when main changed the same lines since the
thread's branch started. The thread is not merged and nothing else about it
changes: it stays ready for review, shows Can't merge and the files that
conflict, and neither the person nor the project chat can merge it while it
is marked. When the person asks, its agent rebases it on main: the thread
goes back to work with an agent, the mark is cleared, its checks no longer
count, and it is handed in and checked again like any other change. The
rebase puts an agent to work, so it waits while the project is paused at its
cap. Steering or closing a marked thread works as for any other; only the
rebase clears the mark.

```quint
pure def canConflictWithMain(t: Thread, by: Actor): bool = canMergeThread(t, by)
pure def conflictWithMain(t: Thread, by: Actor): Thread = { ...t, cantMerge: true }

pure def canRebase(t: Thread, by: Actor): bool =
  by == Person and t.stage == Review and t.cantMerge and mayStartWork(t)
pure def rebase(t: Thread, by: Actor): Thread =
  { ...t, stage: Working, cantMerge: false, checksPassed: false, agents: 1, stopped: false }

pure def stepCantMergeOnlyByAConflictUntilRebased(before: Thread, via: str, after: Thread): bool =
  ((after.cantMerge and not(before.cantMerge)) implies
    (via == "conflictWithMain" and after.stage == Review and not(after.merged))) and
  ((before.cantMerge and not(after.cantMerge)) implies (via == "rebase" and after.stage == Working))

pure def alwaysCantMergeIsNeverMerged(t: Thread): bool = t.cantMerge implies not(t.merged)

pure def sometimesCantMerge(t: Thread): bool = t.stage == Review and t.cantMerge

pure val eval_witness_sometimesCantMerge =
  (("startThread", Person), ("handIn", Agent), ("conflictWithMain", Person))

pure val eval_witness_canRebase =
  (("startThread", Person), ("handIn", Agent), ("conflictWithMain", Person), ("rebase", Person))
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

### Merging all ready threads merges each ready, passed thread in order and stops at the first that cannot merge

The person merges them in the order given, in one action. A thread that is
not ready for review, whose checks have not passed, or that is already
marked Can't merge, is left as it is. A thread cannot merge when its merge
conflicts with main: it stays ready for review, marked Can't merge, and
every thread after it is left as it was.

```quint
type Queued = { thread: Thread, mergesCleanly: bool }
type Batch = { threads: List[Thread], stopped: bool }

pure def canMergeReady(t: Thread, by: Actor): bool =
  by == Person and t.stage == Review and t.checksPassed and not(t.cantMerge)
pure def mergeReady(t: Thread, by: Actor): Thread = mergeThread(t, Person)

pure val noneMergedYet: Batch = { threads: List(), stopped: false }

pure def mergeAllReady(queue: List[Queued]): List[Thread] =
  queue.foldl(noneMergedYet, (b, q) =>
    if (b.stopped or not(canMergeReady(q.thread, Person))) { ...b, threads: b.threads.append(q.thread) }
    else if (q.mergesCleanly) { ...b, threads: b.threads.append(mergeReady(q.thread, Person)) }
    else { threads: b.threads.append({ ...q.thread, cantMerge: true }), stopped: true }
  ).threads

pure def cannotMerge(q: Queued): bool = canMergeReady(q.thread, Person) and not(q.mergesCleanly)
pure def mergedInTurn(q: Queued): Thread = if (canMergeReady(q.thread, Person)) mergeReady(q.thread, Person) else q.thread

pure def lawMergeAllReadyStopsAtTheFirstThatCannotMerge(queue: List[Queued], stuck: Queued, rest: List[Queued]): bool =
  queue.every(q => not(cannotMerge(q))) implies
    (mergeAllReady(queue) == queue.listMap(q => mergedInTurn(q)) and
     (cannotMerge(stuck) implies
        mergeAllReady(queue.append(stuck).concat(rest)) ==
          queue.listMap(q => mergedInTurn(q)).append({ ...stuck.thread, cantMerge: true }).concat(rest.listMap(q => q.thread))))

pure val readyThread: Thread = { ...initial, stage: Review, checksPassed: true }
pure val queueValues = Set(
  List(),
  List({ thread: readyThread, mergesCleanly: true }),
  List({ thread: readyThread, mergesCleanly: true }, { thread: initial, mergesCleanly: false },
       { thread: readyThread, mergesCleanly: true }),
  List({ thread: readyThread, mergesCleanly: true }, { thread: readyThread, mergesCleanly: false })
)
pure val stuckValues = Set({ thread: readyThread, mergesCleanly: false }, { thread: initial, mergesCleanly: false })
pure val restValues = Set(
  List(),
  List({ thread: readyThread, mergesCleanly: true }, { thread: initial, mergesCleanly: true }),
  List({ thread: readyThread, mergesCleanly: false }, { thread: readyThread, mergesCleanly: true })
)

pure val eval_witness_canMergeReady =
  (("startThread", ProjectChat), ("handIn", Agent), ("recordChecks", true, Checks), ("mergeReady", Person))
```
