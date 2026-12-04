# Delivery

What every message between two cells can rely on, proved once for every
wire: the emitting cell writes the message to its outbox in the same commit
as the step that caused it, the network repeats and reorders what is in
flight, the receiving cell remembers in its inbox every message it applied,
and either cell can crash between its commit and its next send. Nothing
here knows an area: a message is its number, the emitting cell's outbox
sequence.

## Story: A message between cells is applied once

> As an area that sends another area a message, I want it applied exactly
> once, whatever the network and the cells do, so that a charge is never
> lost and never taken twice.

### Delivery is the outbox, the network, the inbox and the replies in flight

`emitted` counts the steps the emitting cell committed, each with one
outbox row numbered after it. The outbox holds the rows not yet
acknowledged; the network the copies in flight, oldest first; the inbox the
numbers the receiving cell applied; `applied` how many times it applied
one; the replies in flight the acknowledgements on their way back. While a
cell is down nothing moves but its restart and the network. `made`,
`repeats` and `crashedWithPending` only record what happened, for the rules
below: the numbers emitted, the repeats the inbox dropped, and whether a cell
ever crashed with a message unacknowledged.

```quint
type Delivery = {
  emitted: int,
  made: Set[int],
  outbox: Set[int],
  net: List[int],
  inbox: Set[int],
  applied: int,
  acks: List[int],
  crashed: bool,
  repeats: int,
  crashedWithPending: bool,
}

pure val initial: Delivery = {
  emitted: 0, made: Set(), outbox: Set(), net: List(), inbox: Set(), applied: 0, acks: List(),
  crashed: false, repeats: 0, crashedWithPending: false,
}

pure val idValues = Set(1, 2, 3, 4)
pure val jValues = Set(0, 1, 2, 3)
```

### A step commits with its outbox row

The emitting cell's step and the row that carries its message are one
commit: there is no moment at which the step happened and the message does
not exist.

```quint
pure def canCommitStep(d: Delivery): bool = not(d.crashed)
pure def commitStep(d: Delivery): Delivery =
  { ...d, emitted: d.emitted + 1, made: d.made.union(Set(d.emitted + 1)), outbox: d.outbox.union(Set(d.emitted + 1)) }
```

### An outbox row is sent again until it is acknowledged

The emitting cell's pump puts a copy of any row still in its outbox on the
network, as often as it runs.

```quint
pure def canPumpRow(d: Delivery, id: int): bool = not(d.crashed) and d.outbox.contains(id)
pure def pumpRow(d: Delivery, id: int): Delivery = { ...d, net: d.net.append(id) }
```

### A message is applied only if the inbox has not seen it, and is always acknowledged

The receiving cell checks its inbox first. A number it has seen is only
acknowledged; a new one is applied, remembered and acknowledged in one
commit.

```quint
pure def canDeliver(d: Delivery, j: int): bool = not(d.crashed) and 0 <= j and j < d.net.length()
pure def deliver(d: Delivery, j: int): Delivery =
  val id = d.net.nthOr(j, 0)
  val rest = { ...d, net: d.net.removeAt(j), acks: d.acks.append(id) }
  if (d.inbox.contains(id)) { ...rest, repeats: d.repeats + 1 }
  else { ...rest, inbox: d.inbox.union(Set(id)), applied: d.applied + 1 }
```

### An acknowledgement removes the outbox row

```quint
pure def canTakeAck(d: Delivery, j: int): bool = not(d.crashed) and 0 <= j and j < d.acks.length()
pure def takeAck(d: Delivery, j: int): Delivery =
  { ...d, acks: d.acks.removeAt(j), outbox: d.outbox.exclude(Set(d.acks.nthOr(j, 0))) }
```

### The network repeats any message in flight

```quint
pure def canRepeat(d: Delivery, j: int): bool = 0 <= j and j < d.net.length()
pure def repeat(d: Delivery, j: int): Delivery = { ...d, net: d.net.append(d.net.nthOr(j, 0)) }
```

### A crash loses what the cells held in memory, never their tables

A cell that crashes loses the replies it had not yet sent or read; its
outbox and inbox are rows, kept.

```quint
pure def canCrash(d: Delivery): bool = not(d.crashed)
pure def crash(d: Delivery): Delivery =
  { ...d, crashed: true, acks: List(), crashedWithPending: d.crashedWithPending or d.outbox.size() > 0 }

pure def canRestart(d: Delivery): bool = d.crashed
pure def restart(d: Delivery): Delivery = { ...d, crashed: false }
```

## Story: Nothing is lost and nothing is taken twice

> As an area that receives messages, I want each one once, so that my
> rules see every message and no message twice.

### A message is applied at most once, however often it arrives

```quint
pure def alwaysAppliedOnce(d: Delivery): bool = d.applied == d.inbox.size()
```

### Only messages that were emitted are kept, sent, applied or acknowledged

```quint
pure def emittedId(d: Delivery, id: int): bool = 1 <= id and id <= d.emitted
pure def alwaysOnlyEmitted(d: Delivery): bool = and {
  d.emitted >= 0,
  d.made.forall(id => emittedId(d, id)),
  d.outbox.forall(id => d.made.contains(id)),
  d.inbox.forall(id => d.made.contains(id)),
  d.net.every(id => d.outbox.contains(id) or d.inbox.contains(id)),
  d.acks.every(id => d.inbox.contains(id)),
}
```

### An outbox row goes only after the receiver applied it

Every message emitted is still in the outbox or already applied. That holds
across a crash between a commit and its send, since a crash keeps both
tables.

```quint
pure def alwaysKeptUntilApplied(d: Delivery): bool = d.made.forall(id => d.outbox.contains(id) or d.inbox.contains(id))
```

### Sometimes a repeated message is dropped by the inbox

```quint
pure def sometimesRepeatDropped(d: Delivery): bool = d.repeats > 0 and d.applied > 0
```

### Sometimes a cell crashes with a message unsent, and the message is still applied once

```quint
pure def sometimesCrashLosesNothing(d: Delivery): bool =
  d.crashedWithPending and not(d.crashed) and d.emitted > 0 and d.outbox.size() == 0 and d.applied == d.emitted

pure val eval_witness_sometimesCrashLosesNothing = (
  "commitStep", "crash", "restart", ("pumpRow", 1), ("deliver", 0), ("takeAck", 0),
)
```
