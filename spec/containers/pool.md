# Container pool

A project's warm spare: the one container kept awake for a thread that has
not started yet. The spare is a container like any other, whose own life,
billing and idle limit are in [Containers](./index.md). Times are whole
seconds.
Why: [PRD, Containers](../product/prd.md#containers).

## Story: Start working in seconds

> As a builder, I want the container my agent works in to be ready in
> seconds, with my project's dependencies and caches already restored, so
> that I never wait for an install.

### A project is active while it started a thread less than the idle limit ago

The pool knows how many spares it holds, how long the spare has waited, how
long ago the project last started a thread, counted up to the idle limit,
and whether that thread found a spare waiting. A project that has started
no thread yet is not active.

```quint
import index as C from "./index"

type Pool = { spares: int, waited: int, quiet: int, startedWarm: bool }

pure val initial: Pool = { spares: 0, waited: 0, quiet: C::idleLimit, startedWarm: false }

pure def active(p: Pool): bool = p.quiet < C::idleLimit
```

### A thread that starts takes the spare when there is one

Starting a thread makes the project active from that second.

```quint
pure def startThread(p: Pool): Pool = { spares: 0, waited: 0, quiet: 0, startedWarm: p.spares > 0 }
```

### Only an active project with no spare is given one

```quint
pure def canWarm(p: Pool): bool = active(p) and p.spares == 0
pure def warm(p: Pool): Pool = { ...p, spares: 1, waited: 0 }
```

### A project never keeps more than one spare

```quint
pure def alwaysAtMostOneSpare(p: Pool): bool = 0 <= p.spares and p.spares <= 1
```

### An active project with no spare gets one

Warming is the platform's own step: unless the project goes quiet first, a
spare is there for the next thread.

```quint
pure def leadsToSpare(p: Pool, later: Pool): bool =
  (active(p) and p.spares == 0) implies (later.spares > 0 or not(active(later)))

pure val fair_warm = "weak"
```

### A thread can start on the spare

```quint
pure def sometimesStartedWarm(p: Pool): bool = p.startedWarm
```

## Story: Clean up after me

> As a builder, I want idle containers put to sleep and forgotten ones
> deleted without my asking, so that I never manage infrastructure.

### Time passing counts how long the project has been quiet and the spare has waited

Both stop at the idle limit, and nothing waits when there is no spare.

```quint
pure val secondsValues = Set(1, 240, 600)

pure def canElapse(p: Pool, seconds: int): bool = seconds > 0

pure def elapse(p: Pool, seconds: int): Pool =
  { ...p,
    quiet: C::atMost(p.quiet + seconds, C::idleLimit),
    waited: if (p.spares > 0) C::atMost(p.waited + seconds, C::idleLimit) else 0 }
```

### The sweeper puts the spare to sleep only at the idle limit

```quint
pure def canSleepSpare(p: Pool): bool = p.spares > 0 and p.waited >= C::idleLimit
pure def sleepSpare(p: Pool): Pool = { ...p, spares: 0, waited: 0 }
```

### A spare at its idle limit is put to sleep

The sweeper does not leave it awake: the next thing that happens to it is a
thread or sleep.

```quint
pure def leadsToSpareReclaimed(p: Pool, later: Pool): bool =
  (p.spares > 0 and p.waited >= C::idleLimit) implies (later.spares == 0 or later.waited < C::idleLimit)

pure val fair_sleepSpare = "weak"
```

### The waits never pass the idle limit, and only a spare waits

```quint
pure def alwaysWaitsWithinLimits(p: Pool): bool =
  0 <= p.quiet and p.quiet <= C::idleLimit and 0 <= p.waited and p.waited <= C::idleLimit and
  (p.spares == 0 implies p.waited == 0)
```

### The spare has waited no longer than the project has been quiet

A spare is warmed after the thread that made the project active, so a spare
at its idle limit belongs to a project that is no longer active, and
putting it to sleep never asks for another.

```quint
pure def alwaysSpareYoungerThanQuiet(p: Pool): bool = p.spares > 0 implies p.waited <= p.quiet

pure def alwaysIdleSpareIsOfAQuietProject(p: Pool): bool =
  (p.spares > 0 and p.waited >= C::idleLimit) implies not(active(p))
```

### The spare leaves only for a thread, or once the project is no longer active

```quint
pure def stepSpareIsNotTakenFromAnActiveProject(before: Pool, after: Pool): bool =
  (before.spares > 0 and after.spares == 0) implies (after.quiet == 0 or not(active(before)))
```

### A project that went quiet can be left with nothing warm

```quint
pure def sometimesNothingWarm(p: Pool): bool = not(active(p)) and p.spares == 0 and p.startedWarm
```
