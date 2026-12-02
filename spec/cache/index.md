# Cache

One cache entry's life: something a container, a check or the builder's own
machine produced once (installed packages, a build output, a proof result)
and that every later run restores instead of producing again. Times are
whole days and sizes whole gigabytes.
Why: [PRD, Cache](../product/prd.md#cache).

## Story: Never install twice

> As a builder, I want everything my project generates cached once and
> restored in every container, every check and on my own machine, so that
> nothing is installed or built twice.

### An entry is absent, cached or expired

It knows what kind of thing it holds, who wrote it and who may read it, the
hash it is stored under and the hash of its content, how many days it has
gone unused, and how often it was written and restored. Five actors reach
it: a run of the organization that owns it (`Run`), that organization's
check on a merged change (`TrustedRun`), a run of another organization
(`Outsider`), VibeCloud itself (`Platform`) and the sweeper.

```quint
type Phase = Absent | Cached | Expired
type Kind = BuildOutput | InstalledPackages | PackageStore | ProofResults | Browsers | Toolchains
type Scope = OrgOnly | Shared
type Actor = Run | TrustedRun | Outsider | Platform | Sweeper
type Entry = {
  phase: Phase, kind: Kind, scope: Scope, writer: Actor,
  address: int, digest: int, unused: int, writes: int, hits: int, lent: int
}

pure val initial: Entry = {
  phase: Absent, kind: BuildOutput, scope: OrgOnly, writer: Run,
  address: 0, digest: 0, unused: 0, writes: 0, hits: 0, lent: 0
}
```

### An entry is stored under the hash of what produced it, and its content always matches that hash

```quint
pure def intact(address: int, digest: int): bool = address == digest
pure val addressValues = Set(1, 2)
pure val digestValues = Set(1, 2)

pure def alwaysCachedIsIntact(e: Entry): bool = e.phase == Cached implies intact(e.address, e.digest)
```

### What is cached is restored, not produced again

A second write of a cached entry is refused: its content is already there.

```quint
pure def stepCachedIsNotWrittenAgain(before: Entry, after: Entry): bool =
  before.phase == Cached implies after.writes == before.writes
```

### Only a cached entry is restored, and a restore counts as a use

```quint
pure def stepOnlyCachedIsRestored(before: Entry, after: Entry): bool =
  (after.hits > before.hits or after.lent > before.lent) implies (before.phase == Cached and after.unused == 0)
```

### An entry that exists was written, and its counts are never negative

```quint
pure def alwaysCountsAreSound(e: Entry): bool =
  e.writes >= 0 and e.hits >= 0 and e.lent >= 0 and (e.phase != Absent implies e.writes >= 1)
```

### One write can serve many restores

```quint
pure def sometimesRestoredNotRebuilt(e: Entry): bool = e.writes == 1 and e.hits >= 3
```

## Story: Keep my cache mine

> As an owner, I want my project's cache read and written only by my own
> organization, so that nobody else's run sees my outputs or plants results
> among them.

### VibeCloud itself writes only public packages and toolchains, and only a trusted run writes proof results

The package store holds public packages. A trusted run is a check on a
merged change; any other run of the organization writes everything but
proof results. Another organization's run and the sweeper write nothing.

```quint
pure def shareable(kind: Kind): bool = kind == PackageStore or kind == Toolchains

pure def mayWrite(kind: Kind, who: Actor): bool =
  if (who == Platform) shareable(kind)
  else if (who == TrustedRun) true
  else who == Run and kind != ProofResults
```

### A writer stores an entry that is not cached, when its content matches its hash

What VibeCloud stored is shared between organizations; everything else is
its organization's alone. A new write starts the entry's restore counts and
its unused days again.

```quint
pure def canStore(e: Entry, kind: Kind, address: int, digest: int, by: Actor): bool =
  e.phase != Cached and intact(address, digest) and mayWrite(kind, by)

pure def store(e: Entry, kind: Kind, address: int, digest: int, by: Actor): Entry = {
  phase: Cached, kind: kind, scope: if (by == Platform) Shared else OrgOnly, writer: by,
  address: address, digest: digest, unused: 0, writes: e.writes + 1, hits: 0, lent: 0
}
```

### The organization restores its own entries, and another organization only shared ones

```quint
pure def mayRead(scope: Scope, who: Actor): bool =
  who == Run or who == TrustedRun or (who == Outsider and scope == Shared)

pure def canHit(e: Entry, by: Actor): bool = e.phase == Cached and mayRead(e.scope, by)

pure def hit(e: Entry, by: Actor): Entry =
  if (by == Outsider) { ...e, unused: 0, lent: e.lent + 1 } else { ...e, unused: 0, hits: e.hits + 1 }
```

### A shared entry is a public package or toolchain that VibeCloud fetched, and nothing else is shared

```quint
pure def alwaysSharedIsPublic(e: Entry): bool =
  (e.scope == Shared) iff (e.writer == Platform and shareable(e.kind))
```

### An entry another organization restored is shared

```quint
pure def alwaysLentIsShared(e: Entry): bool = e.lent > 0 implies e.scope == Shared
```

### A cached entry was written by someone allowed to write it

So a cached proof result always came from a trusted run.

```quint
pure def alwaysWriterIsAllowed(e: Entry): bool = e.phase == Cached implies mayWrite(e.kind, e.writer)
```

### A trusted run's proof result is restored by later runs

```quint
pure def sometimesTrustedProofRestored(e: Entry): bool = e.kind == ProofResults and e.hits >= 1
```

### Another organization restores a toolchain VibeCloud fetched

```quint
pure def sometimesToolchainLent(e: Entry): bool = e.kind == Toolchains and e.lent >= 1
```

## Story: Forget what nobody uses

> As the person paying, I want cache entries nobody restores to expire on a
> schedule I can read, and my organization's cache capped, so that storage
> never grows without limit.

### Build outputs and installed packages are kept 14 days unused, everything else 30

```quint
pure val shortLife = 14
pure val longLife = 30
pure val daysValues = Set(1, 7, 14, 30)

pure def limitOf(kind: Kind): int =
  if (kind == BuildOutput or kind == InstalledPackages) shortLife else longLife
```

### Days unused grow with time, for a cached entry, up to its limit

```quint
pure def atMost(a: int, b: int): int = if (a < b) a else b

pure def canElapse(e: Entry, days: int): bool = days > 0 and e.phase == Cached
pure def elapse(e: Entry, days: int): Entry = { ...e, unused: atMost(e.unused + days, limitOf(e.kind)) }
```

### Days unused are never negative and never pass the entry's limit

```quint
pure def alwaysUnusedWithinLimit(e: Entry): bool = 0 <= e.unused and e.unused <= limitOf(e.kind)
```

### Only the sweeper expires an entry, and only one unused to its limit

An entry somebody still restores is never expired under them.

```quint
pure def canExpire(e: Entry, by: Actor): bool =
  by == Sweeper and e.phase == Cached and e.unused >= limitOf(e.kind)
pure def expire(e: Entry, by: Actor): Entry = { ...e, phase: Expired }

pure def stepExpiryNeedsDisuse(before: Entry, after: Entry): bool =
  (before.phase == Cached and after.phase != Cached) implies before.unused >= limitOf(before.kind)
```

### An entry unused to its limit is expired

The sweeper does not leave it cached: the next thing that happens to it is a
restore or its end.

```quint
pure def leadsToForgotten(e: Entry, later: Entry): bool =
  (e.phase == Cached and e.unused >= limitOf(e.kind)) implies
    (later.phase != Cached or later.unused < limitOf(later.kind))

pure val fair_expire = "weak"
```

### An organization holds at most 20 GB: making room for an entry evicts just enough

The least recently used entries go first. This spec follows one entry, so
it says only how much must go: nothing while the organization is under its
quota, and never more than it holds.

```quint
pure val quotaGb = 20
pure val usedValues = Set(0, 5, 19, 20)
pure val incomingValues = Set(1, 2, 20, 25)

pure def evicted(used: int, incoming: int): int =
  if (used + incoming > quotaGb) used + incoming - quotaGb else 0

pure def lawEvictionKeepsTheQuota(used: int, incoming: int): bool =
  val gone = evicted(used, incoming)
  (0 <= used and used <= quotaGb and 0 <= incoming and incoming <= quotaGb) implies
    (0 <= gone and gone <= used and used + incoming - gone <= quotaGb)
```

### The sweeper can forget an entry nobody restored

```quint
pure def sometimesForgotten(e: Entry): bool = e.phase == Expired and e.hits == 0 and e.lent == 0
```

### An expired entry can be produced and cached again

```quint
pure def sometimesCachedAgain(e: Entry): bool = e.phase == Cached and e.writes >= 2

pure val eval_witness_sometimesCachedAgain = (
  ("store", BuildOutput, 1, 1, Run),
  ("elapse", 14, Sweeper),
  ("expire", Sweeper),
  ("store", BuildOutput, 2, 2, Run)
)
```
