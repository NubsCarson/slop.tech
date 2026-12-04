# Containers

One cloud container's life: the box an agent, a check or a build works in.
No member ever provisions one; a project gets them when work arrives and
loses them when it stops. The spare a project keeps warm for its next thread
is in [Pool](./pool.md). Times are whole seconds. On screen a container is
a machine, listed in Project settings › Machines.
Why: [PRD, Containers](../product/prd.md#containers).

## Story: Start working in seconds

> As a builder, I want the container my agent works in to be ready in
> seconds, with my project's dependencies and caches already restored, so
> that I never wait for an install.

### A container is cold, provisioning, ready, busy, hibernated or destroyed

It also knows whether its cache was restored, how long it has sat ready with
nothing to do, how long it has slept, how many seconds were billed for it,
how many runs it has taken, whether the sweeper put it to sleep or deleted
it, and how many seconds of sleep the sweeper has saved. A member who
may build and the sweeper act on it through events of their own;
provisioning, restoring and the passing of time are the platform's own, and
runs start and end with the work. A member may build when their role may
Build in
[identity](../identity/index.md#each-role-may-do-what-its-row-of-the-permission-table-says-and-nothing-else):
an Owner, an Admin or a Developer, and not a Billing member or a Reviewer.

```quint
type Role = Owner | Admin | Developer | Billing | Reviewer
type Phase = Cold | Provisioning | Ready | Busy | Hibernated | Destroyed
type Container = {
  phase: Phase, restored: bool, idle: int, asleep: int, billed: int, runs: int,
  sleptBySweeper: bool, swept: bool, saved: int
}

pure val initial: Container = {
  phase: Cold, restored: false, idle: 0, asleep: 0, billed: 0, runs: 0,
  sleptBySweeper: false, swept: false, saved: 0
}

pure def mayBuild(who: Role): bool = who == Owner or who == Admin or who == Developer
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

### A container that work asks for is provisioned without anyone asking

Provisioning is the platform's own step: unless a member who may build
destroys it first, a cold container does not stay cold.

```quint
pure def leadsToProvisioned(c: Container, later: Container): bool =
  c.phase == Cold implies later.phase != Cold

pure val fair_provision = "weak"
```

### A container being provisioned becomes ready

Restoring is the platform's own step: it does not leave a container
provisioning for ever.

```quint
pure def leadsToReady(c: Container, later: Container): bool =
  c.phase == Provisioning implies later.phase != Provisioning

pure val fair_restore = "weak"
```

### A busy container has taken a run

The number of runs a container has taken is never negative.

```quint
pure def alwaysBusyHasRun(c: Container): bool = c.runs >= 0 and (c.phase == Busy implies c.runs > 0)
```

### A container can take a second run without being provisioned again

```quint
pure def sometimesReused(c: Container): bool = c.phase == Busy and c.runs >= 2
```

## Story: Pay only for seconds that work

> As the person paying, I want a container billed by the second while it is
> awake, never while it sleeps, and never for idling past a limit I can see,
> so that a forgotten container costs nothing.

The idle limit and the retention are fixed: no member sets them, and the
screen states them as facts.

### An idle container is billed for at most ten minutes, and a sleeping one is kept for seven days

```quint
pure val idleLimit = 600
pure val retention = 604800
pure val secondsValues = Set(1, 240, 600, 604800)
```

### Time passing bills a busy container in full and an idle one up to the idle limit

A sleeping container counts how long it has slept, up to the retention, and
is billed nothing; one the sweeper put to sleep also adds every second to
what the sweeper has saved. Time does not pass for a container that is cold,
provisioning or destroyed.

```quint
pure def atMost(a: int, b: int): int = if (a < b) a else b

pure def canElapse(c: Container, seconds: int): bool =
  seconds > 0 and (c.phase == Ready or c.phase == Busy or c.phase == Hibernated)

pure def elapse(c: Container, seconds: int): Container =
  val charged = atMost(seconds, idleLimit - c.idle)
  if (c.phase == Busy) { ...c, billed: c.billed + seconds }
  else if (c.phase == Ready) { ...c, idle: c.idle + charged, billed: c.billed + charged }
  else {
    ...c,
    asleep: atMost(c.asleep + seconds, retention),
    saved: if (c.sleptBySweeper) c.saved + seconds else c.saved
  }
```

### Idle time never passes the idle limit, and sleep never passes the retention

```quint
pure def alwaysWithinLimits(c: Container): bool =
  0 <= c.idle and c.idle <= idleLimit and 0 <= c.asleep and c.asleep <= retention
```

### An idle container is never billed past the idle limit

Whatever happens to a ready container, the seconds billed for it grow by no
more than what is left of its idle limit.

```quint
pure def stepIdleBilledToTheLimit(before: Container, after: Container): bool =
  before.phase == Ready implies after.billed - before.billed <= idleLimit - before.idle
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
pure def alwaysBilledIsNotNegative(c: Container): bool = c.billed >= 0
```

## Story: Clean up after me

> As a builder, I want idle containers put to sleep and forgotten ones
> deleted without my asking, so that I never manage infrastructure.

On screen a member who may build puts a ready machine to sleep with "Sleep
now", wakes a sleeping one with "Wake" and destroys one with "Delete", all on
its row in Project settings › Machines; "Delete" is not shown on a busy
machine, and none of the three is shown to a member who may not build, such
as a Billing member. What the sweeper did is shown as "Cleaned up", with
what cleanup saved this month for a member who sees usage, and the Running
list counts the machines cleaned up in the last day. What the daily sweep
finds at a provider that no record owns is shown only to staff, in Staff
console › Cleanup.

### A member who may build can put a ready container to sleep at any time, and wake it; the sweeper only at the idle limit

`hibernate` and `wake` are a member's events and `sleepIdle` the sweeper's,
which records that the sweeper put the container to sleep. Waking brings the
container back ready, with its cache, and starts its idle time and its sleep
again.

```quint
pure def canHibernate(c: Container, by: Role): bool = mayBuild(by) and c.phase == Ready
pure def hibernate(c: Container, by: Role): Container =
  { ...c, phase: Hibernated, asleep: 0, sleptBySweeper: false }

pure def canSleepIdle(c: Container): bool = c.phase == Ready and c.idle >= idleLimit
pure def sleepIdle(c: Container): Container = { ...c, phase: Hibernated, asleep: 0, sleptBySweeper: true }

pure def canWake(c: Container, by: Role): bool = mayBuild(by) and c.phase == Hibernated
pure def wake(c: Container, by: Role): Container =
  { ...c, phase: Ready, idle: 0, asleep: 0, sleptBySweeper: false }
```

### A member who may build can destroy a container that is not busy; the sweeper only one left asleep seven days

`destroy` is a member's event and `sweep` the sweeper's, which records that
the sweeper deleted the container.

```quint
pure def canDestroy(c: Container, by: Role): bool =
  mayBuild(by) and c.phase != Destroyed and c.phase != Busy
pure def destroy(c: Container, by: Role): Container = { ...c, phase: Destroyed }

pure def canSweep(c: Container): bool = c.phase == Hibernated and c.asleep >= retention
pure def sweep(c: Container): Container = { ...c, phase: Destroyed, swept: true }
```

### Only an Owner, an Admin or a Developer sleeps, wakes or deletes a machine

Sleep now, Wake and Delete need Build: a Billing member and a Reviewer do
none of them.

```quint
pure def lawOnlyBuildersActOnMachines(c: Container, by: Role): bool =
  (canHibernate(c, by) or canWake(c, by) or canDestroy(c, by)) implies
    (by == Owner or by == Admin or by == Developer)
```

### A run is never hibernated or destroyed under the agent doing it

```quint
pure def stepBusyIsNotInterrupted(before: Container, after: Container): bool =
  before.phase == Busy implies (after.phase == Busy or after.phase == Ready)
```

### A container at its idle limit is put to sleep

The sweeper does not leave it ready: the next thing that happens to it is a
run, sleep or its end. A member need do nothing.

```quint
pure def leadsToReclaimed(c: Container, later: Container): bool =
  (c.phase == Ready and c.idle >= idleLimit) implies (later.phase != Ready or later.idle < idleLimit)

pure val fair_sleepIdle = "weak"
```

### A container that has slept through the retention is deleted

The sweeper does not leave it asleep: unless a member who may build wakes it
or destroys it first, the sweeper deletes it.

```quint
pure def leadsToSwept(c: Container, later: Container): bool =
  (c.phase == Hibernated and c.asleep >= retention) implies later.phase != Hibernated

pure val fair_sweep = "weak"
```

### Only a container that has slept through the retention is swept

A container the sweeper deleted is destroyed, and had slept the whole
retention when it was.

```quint
pure def alwaysSweptSleptThrough(c: Container): bool =
  c.swept implies (c.phase == Destroyed and c.asleep >= retention)
```

### A container that is not asleep or destroyed carries no past sleep

So the retention counts one unbroken sleep: a container that was woken
starts from nothing the next time it sleeps.

```quint
pure def alwaysOnlySleepersHaveSlept(c: Container): bool =
  (c.phase != Hibernated and c.phase != Destroyed) implies c.asleep == 0
```

### Cleanup saves each second a container sleeps because the sweeper put it to sleep

What cleanup saved only grows, and grows only while the container sleeps
after the sweeper, not a member, put it to sleep: waking it ends the saving
and keeps what was saved, so only a sleeping or deleted container is marked
as put to sleep by the sweeper. Deleting a sleeping container saves nothing
more, as sleep is already free. Machines shows these seconds at the machine's
hourly rate, summed over this month, as what cleanup saved.

```quint
pure def stepSavedOnlyWhileSleptBySweeper(before: Container, after: Container): bool =
  after.saved >= before.saved and
    (after.saved > before.saved implies (before.phase == Hibernated and before.sleptBySweeper))

pure def alwaysSleptBySweeperIsAsleepOrGone(c: Container): bool =
  c.saved >= 0 and (c.sleptBySweeper implies (c.phase == Hibernated or c.phase == Destroyed))
```

### Only an Owner, an Admin or a Billing member sees what cleanup saved

They are the members who may see usage in
[identity](../identity/index.md#each-role-may-do-what-its-row-of-the-permission-table-says-and-nothing-else);
anyone else is shown no saving.

```quint
pure def maySeeUsage(who: Role): bool = who == Owner or who == Admin or who == Billing

pure def savingShown(saved: int, who: Role): int = if (maySeeUsage(who)) saved else 0

pure def lawOnlyUsageSeesTheSaving(saved: int, who: Role): bool =
  savingShown(saved, who) == (if (who == Owner or who == Admin or who == Billing) saved else 0)
```

### Each day a sweep stops what no record owns at a provider and lists it for staff with its cost so far

A provider resource that no VibeCloud record owns, such as a machine left
running at a provider after its project was deleted, is stopped by the daily
sweep and listed in Staff console › Cleanup with its provider, its age in
hours and what it has cost so far, for staff to delete at the provider. The
sweep never stops or lists a resource a record owns, and changes no
resource's provider, age or cost.

```quint
type AtProvider = { provider: str, owned: bool, running: bool, hours: int, cents: int, listed: bool }

pure val unownedSweepHours = 24

pure def sweepProvider(r: AtProvider): AtProvider =
  if (r.owned) r else { ...r, running: false, listed: true }

pure def lawSweepStopsOnlyTheUnowned(provider: str, owned: bool, running: bool, hours: int, cents: int): bool =
  val after = sweepProvider({ provider: provider, owned: owned, running: running, hours: hours, cents: cents, listed: false })
  after.running == (running and owned) and after.listed == not(owned) and
    after.provider == provider and after.hours == hours and after.cents == cents
```

### The sweeper can delete a container nobody came back to

```quint
pure def sometimesSweptAway(c: Container): bool = c.phase == Destroyed and c.swept
```

### Cleanup can save a member the cost of a container nobody came back to

```quint
pure def sometimesCleanupSaved(c: Container): bool = c.phase == Hibernated and c.sleptBySweeper and c.saved > 0
```
