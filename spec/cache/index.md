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

### An entry is absent, cached, expired or evicted

It knows what kind of thing it holds, who wrote it and who may read it, the
hash it is stored under and the hash of its content, its size, how many days
it has gone unused, how often it was written, and how often restored: by its
own organization (`hits`), of those by a check on a merged change
(`relied`), and by another organization (`lent`). `others` is the gigabytes
its organization's other entries hold. Five actors reach it: a run of the
organization that owns it (`Run`), that organization's check on a merged
change (`TrustedRun`), a run of another organization (`Outsider`), VibeCloud
itself (`Platform`) and the sweeper.

```quint
type Phase = Absent | Cached | Expired | Evicted
type Kind = BuildOutput | InstalledPackages | PackageStore | ProofResults | Browsers | Toolchains
type Scope = OrgOnly | Shared
type Actor = Run | TrustedRun | Outsider | Platform | Sweeper
type Entry = {
  phase: Phase, kind: Kind, scope: Scope, writer: Actor, address: int, digest: int, gb: int,
  unused: int, writes: int, hits: int, relied: int, lent: int, others: int
}

pure val initial: Entry = {
  phase: Absent, kind: BuildOutput, scope: OrgOnly, writer: Run, address: 0, digest: 0, gb: 0,
  unused: 0, writes: 0, hits: 0, relied: 0, lent: 0, others: 0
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
  e.writes >= 0 and e.hits >= 0 and e.relied >= 0 and e.lent >= 0 and
  (e.phase != Absent implies e.writes >= 1)
```

### One write can serve many restores

```quint
pure def sometimesRestoredNotRebuilt(e: Entry): bool = e.writes == 1 and e.hits >= 3
```

## Story: Keep my cache mine

> As an owner, I want my project's cache read and written only by my own
> organization, so that nobody else's run sees my outputs or plants results
> among them.

### VibeCloud itself writes only public packages and toolchains, and the organization's own runs write every kind

The package store holds public packages. Any run of the organization caches
what it produced, proof results too, so a push whose inputs have not changed
does not prove again; but a proof result is trusted only when a trusted run,
a check on a merged change, wrote it. Another organization's run and the
sweeper write nothing.

```quint
pure def shareable(kind: Kind): bool = kind == PackageStore or kind == Toolchains
pure def mayWrite(kind: Kind, who: Actor): bool =
  if (who == Platform) shareable(kind) else who == Run or who == TrustedRun
pure def trusted(kind: Kind, writer: Actor): bool = kind != ProofResults or writer == TrustedRun
```

### A writer stores an entry that is not cached, when its content matches its hash and it fits in the quota

What VibeCloud stored is shared between organizations and counts against no
quota; everything else is its organization's alone, and storing it evicts
just enough of that organization's other entries to make room. An entry
larger than the whole quota is refused. A new write starts the entry's
restore counts and its unused days again.

```quint
pure def canStore(e: Entry, kind: Kind, address: int, digest: int, gb: int, by: Actor): bool =
  e.phase != Cached and intact(address, digest) and mayWrite(kind, by) and
  0 < gb and (by == Platform or gb <= quotaGb)
pure def store(e: Entry, kind: Kind, address: int, digest: int, gb: int, by: Actor): Entry = {
  phase: Cached, kind: kind, scope: if (by == Platform) Shared else OrgOnly, writer: by,
  address: address, digest: digest, gb: gb, unused: 0, writes: e.writes + 1, hits: 0, relied: 0, lent: 0,
  others: if (by == Platform) e.others else e.others - evicted(e.others, gb)
}
```

### The organization restores its own entries, a check on a merged change only trusted ones, and another organization only shared ones

An ordinary run cannot plant a pass that a merged change is then judged by:
whatever proof result such a check relied on, a trusted run wrote.

```quint
pure def mayRead(scope: Scope, who: Actor): bool =
  who == Run or who == TrustedRun or (who == Outsider and scope == Shared)
pure def canHit(e: Entry, by: Actor): bool =
  e.phase == Cached and mayRead(e.scope, by) and (by == TrustedRun implies trusted(e.kind, e.writer))
pure def hit(e: Entry, by: Actor): Entry =
  if (by == Outsider) { ...e, unused: 0, lent: e.lent + 1 }
  else { ...e, unused: 0, hits: e.hits + 1, relied: if (by == TrustedRun) e.relied + 1 else e.relied }
pure def alwaysReliedOnIsTrusted(e: Entry): bool = e.relied > 0 implies trusted(e.kind, e.writer)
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

Nothing another organization's run or the sweeper wrote is ever cached.

```quint
pure def alwaysWriterIsAllowed(e: Entry): bool = e.phase == Cached implies mayWrite(e.kind, e.writer)
```

### A trusted run's proof result is restored by a later check on a merged change

```quint
pure def sometimesTrustedProofRestored(e: Entry): bool =
  e.kind == ProofResults and e.writer == TrustedRun and e.relied >= 1
```

### An ordinary run's proof result is restored by a later ordinary run

```quint
pure def sometimesOwnProofReused(e: Entry): bool = e.kind == ProofResults and e.writer == Run and e.hits >= 1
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

```quint
pure def canExpire(e: Entry, by: Actor): bool =
  by == Sweeper and e.phase == Cached and e.unused >= limitOf(e.kind)
pure def expire(e: Entry, by: Actor): Entry = { ...e, phase: Expired }
```

### An entry unused to its limit is expired, unless it is restored or evicted first

The sweeper does not leave it: it does not stay cached and unused for ever.

```quint
pure def leadsToForgotten(e: Entry, later: Entry): bool =
  (e.phase == Cached and e.unused >= limitOf(e.kind)) implies
    (later.phase != Cached or later.unused < limitOf(later.kind))
pure val fair_expire = "weak"
```

### An organization holds at most 20 GB: making room for an entry evicts just enough

Only the organization's own entries count, and a cached one takes at least
a gigabyte. This spec follows one entry and counts the rest in gigabytes.
Making room evicts nothing while the incoming entry fits, and otherwise
exactly what brings the organization back to its quota.

```quint
pure val quotaGb = 20
pure val usedValues = Set(0, 5, 19, 20)
pure val incomingValues = Set(1, 2, 20, 25)
pure val gbValues = Set(1, 5, 20, 25)
pure def evicted(used: int, incoming: int): int =
  if (used + incoming > quotaGb) used + incoming - quotaGb else 0
pure def lawEvictionKeepsTheQuota(used: int, incoming: int): bool =
  val gone = evicted(used, incoming)
  (0 <= used and used <= quotaGb and 0 <= incoming and incoming <= quotaGb) implies
    (0 <= gone and gone <= used and
      (if (used + incoming <= quotaGb) gone == 0 else used + incoming - gone == quotaGb))
pure def mine(e: Entry): int = if (e.phase == Cached and e.scope == OrgOnly) e.gb else 0
pure def held(e: Entry): int = e.others + mine(e)
pure def alwaysWithinQuota(e: Entry): bool =
  0 <= e.others and (e.phase == Cached implies e.gb > 0) and held(e) <= quotaGb
```

### The sweeper evicts an entry only to make room, and only when no other entry has gone unused longer

The least recently used goes first, so this end can come before the limit:
an entry restored yesterday goes when an incoming one does not fit and
everything else was restored since. `oldestOther` is the most days any other
entry of the organization has gone unused. A shared entry is never evicted.

```quint
pure val oldestOtherValues = Set(0, 14, 30)
pure def canEvict(e: Entry, incoming: int, oldestOther: int, by: Actor): bool =
  by == Sweeper and e.phase == Cached and e.scope == OrgOnly and 0 < incoming and incoming <= quotaGb and
  evicted(held(e), incoming) > 0 and e.unused >= oldestOther
pure def evict(e: Entry, incoming: int, oldestOther: int, by: Actor): Entry = { ...e, phase: Evicted }
```

### The organization's other entries are stored and expired within the same quota

Another entry is stored when the room it needs can be made from the entries
beside this one, and those are evicted in this one's place only when one of
them has gone unused at least as long. The sweeper expires them too.

```quint
pure val goneValues = Set(1, 5, 20)
pure def canStoreAnother(e: Entry, incoming: int, oldestOther: int, by: Actor): bool =
  val gone = evicted(held(e), incoming)
  (by == Run or by == TrustedRun) and 0 < incoming and incoming <= quotaGb and gone <= e.others and
  (gone == 0 or mine(e) == 0 or e.unused <= oldestOther)
pure def storeAnother(e: Entry, incoming: int, oldestOther: int, by: Actor): Entry =
  { ...e, others: e.others + incoming - evicted(held(e), incoming) }
pure def canExpireAnother(e: Entry, gone: int, by: Actor): bool = by == Sweeper and 0 < gone and gone <= e.others
pure def expireAnother(e: Entry, gone: int, by: Actor): Entry = { ...e, others: e.others - gone }
```

### A cached entry ends only by expiry at its limit or by an eviction that frees room

```quint
pure def stepEndsByExpiryOrEviction(before: Entry, via: str, after: Entry): bool =
  (before.phase == Cached and after.phase != Cached) implies
    ((via == "expire" and after.phase == Expired and before.unused >= limitOf(before.kind)) or
     (via == "evict" and after.phase == Evicted and before.scope == OrgOnly and held(after) < held(before)))
```

### The sweeper can forget an entry nobody restored

```quint
pure def sometimesForgotten(e: Entry): bool = e.phase == Expired and e.hits == 0 and e.lent == 0
```

### An entry can be evicted for room before its limit

```quint
pure def sometimesEvictedBeforeItsLimit(e: Entry): bool = e.phase == Evicted and e.unused < limitOf(e.kind)
```

### An organization can hold exactly its quota, this entry and others together

```quint
pure def sometimesAtQuota(e: Entry): bool = e.phase == Cached and e.others > 0 and held(e) == quotaGb
```

### An expired entry can be produced and cached again

```quint
pure def sometimesCachedAgain(e: Entry): bool = e.phase == Cached and e.writes >= 2
pure val eval_witness_sometimesCachedAgain =
  (("store", BuildOutput, 1, 1, 1, Run), ("elapse", 14, Sweeper), ("expire", Sweeper), ("store", BuildOutput, 2, 2, 1, Run))
```
