# Containers

One cloud container's life: the box an agent, a check or a build works in.
The owner never provisions one; a project gets them when work arrives and
loses them when it stops. Times are whole seconds.
Why: [PRD, Containers](../product/prd.md#containers).

## Story: Start working in seconds

> As a builder, I want the container my agent works in to be ready in
> seconds, with my project's dependencies and caches already restored, so
> that I never wait for an install.

### A container is cold, provisioning, ready, busy, hibernated or destroyed

It also knows whether its cache was restored, how long it has sat ready with
nothing to do, how long it has slept, how many seconds were billed for it
and how many runs it has taken. Its owner and the sweeper act on it.

```quint
type Phase = Cold | Provisioning | Ready | Busy | Hibernated | Destroyed
type Actor = Owner | Sweeper
type Container = { phase: Phase, restored: bool, idle: int, asleep: int, billed: int, runs: int }

pure val initial: Container = { phase: Cold, restored: false, idle: 0, asleep: 0, billed: 0, runs: 0 }
```

### A cold container is provisioned, and is ready once its cache is restored

```quint
pure def canProvision(c: Container): bool = c.phase == Cold
pure def provision(c: Container): Container = { ...c, phase: Provisioning }

pure def canRestore(c: Container): bool = c.phase == Provisioning
pure def restore(c: Container): Container = { ...c, phase: Ready, restored: true }
```

### Only a ready container takes a run, and gives it back when the run ends

```quint
pure def canStartRun(c: Container): bool = c.phase == Ready
pure def startRun(c: Container): Container = { ...c, phase: Busy, idle: 0, runs: c.runs + 1 }

pure def canEndRun(c: Container): bool = c.phase == Busy
pure def endRun(c: Container): Container = { ...c, phase: Ready, idle: 0 }
```

### A container that can work has its cache restored

```quint
pure def alwaysWorkingIsRestored(c: Container): bool =
  (c.phase == Ready or c.phase == Busy or c.phase == Hibernated) implies c.restored
```

### A busy container has taken a run

```quint
pure def alwaysBusyHasRun(c: Container): bool = c.phase == Busy implies c.runs > 0
```

### A container can take a second run without being provisioned again

```quint
pure def sometimesReused(c: Container): bool = c.phase == Busy and c.runs >= 2
```

## Story: Pay only for seconds that work

> As the person paying, I want a container billed by the second while it is
> awake, never while it sleeps, and never for idling past a limit I can see,
> so that a forgotten container costs nothing.

### An idle container is billed for at most ten minutes, and a sleeping one is kept for seven days

```quint
pure val idleLimit = 600
pure val retention = 604800
pure val secondsValues = Set(1, 240, 600, 604800)
```

### Time passing bills a busy container in full and an idle one up to the idle limit

A sleeping container counts how long it has slept, up to the retention, and
is billed nothing. Time does not pass for a container that is cold,
provisioning or destroyed.

```quint
pure def atMost(a: int, b: int): int = if (a < b) a else b

pure def canElapse(c: Container, seconds: int): bool =
  seconds > 0 and (c.phase == Ready or c.phase == Busy or c.phase == Hibernated)

pure def elapse(c: Container, seconds: int): Container =
  val charged = atMost(seconds, idleLimit - c.idle)
  if (c.phase == Busy) { ...c, billed: c.billed + seconds }
  else if (c.phase == Ready) { ...c, idle: c.idle + charged, billed: c.billed + charged }
  else { ...c, asleep: atMost(c.asleep + seconds, retention) }
```

### Idle time never passes the idle limit, and sleep never passes the retention

```quint
pure def alwaysWithinLimits(c: Container): bool =
  0 <= c.idle and c.idle <= idleLimit and 0 <= c.asleep and c.asleep <= retention
```

### Nothing is billed for a container that is not awake

```quint
pure def awake(c: Container): bool = c.phase == Ready or c.phase == Busy

pure def stepOnlyAwakeIsBilled(before: Container, after: Container): bool =
  not(awake(before)) implies after.billed == before.billed
```

### What was billed is never taken back, and never negative

```quint
pure def stepBilledOnlyGrows(before: Container, after: Container): bool = after.billed >= before.billed
pure def alwaysBilledIsNotNegative(c: Container): bool = c.billed >= 0 and c.runs >= 0
```

## Story: Clean up after me

> As a builder, I want idle containers put to sleep and forgotten ones
> deleted without my asking, so that I never manage infrastructure.

### The owner can hibernate a ready container at any time; the sweeper only at the idle limit

Waking brings it back ready, with its cache, and starts its idle time again.

```quint
pure def canHibernate(c: Container, by: Actor): bool =
  c.phase == Ready and (by == Owner or c.idle >= idleLimit)
pure def hibernate(c: Container, by: Actor): Container = { ...c, phase: Hibernated, asleep: 0 }

pure def canWake(c: Container): bool = c.phase == Hibernated
pure def wake(c: Container): Container = { ...c, phase: Ready, idle: 0 }
```

### The owner can destroy a container that is not busy; the sweeper only one that has slept through the retention

```quint
pure def canDestroy(c: Container, by: Actor): bool =
  c.phase != Destroyed and c.phase != Busy and
  (by == Owner or (c.phase == Hibernated and c.asleep >= retention))
pure def destroy(c: Container, by: Actor): Container = { ...c, phase: Destroyed }
```

### A run is never hibernated or destroyed under the agent doing it

```quint
pure def stepBusyIsNotInterrupted(before: Container, after: Container): bool =
  before.phase == Busy implies (after.phase == Busy or after.phase == Ready)
```

### A container at its idle limit is put to sleep

The sweeper does not leave it ready: the next thing that happens to it is a
run, sleep or its end.

```quint
pure def leadsToReclaimed(c: Container, later: Container): bool =
  (c.phase == Ready and c.idle >= idleLimit) implies (later.phase != Ready or later.idle < idleLimit)

pure val fair_hibernate = "weak"
```

### The sweeper can delete a container nobody came back to

```quint
pure def sometimesSweptAway(c: Container): bool = c.phase == Destroyed and c.asleep >= retention
```
