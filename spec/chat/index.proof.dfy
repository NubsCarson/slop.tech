lemma {:induction false} FoldMergesWhileClean(f: (Batch, Queued) -> Batch, c: Batch, queue: seq<Queued>)
  requires !c.stopped
  requires forall d: Batch, i :: 0 <= i < |queue| && !d.stopped ==> f(d, queue[i]) == Batch(d.threads + [mergedInTurn(queue[i])], false)
  ensures Std.Collections.Seq.FoldLeft(f, c, queue) == Batch(c.threads + seq(|queue|, i_map requires 0 <= i_map < |queue| => var q := queue[i_map]; mergedInTurn(q)), false)
  decreases |queue|
{
  if |queue| == 0 {
    assert c.threads + seq(|queue|, i_map requires 0 <= i_map < |queue| => var q := queue[i_map]; mergedInTurn(q)) == c.threads;
  } else {
    CleanStepOnHead(f, c, queue);
    CleanStepOnTail(f, queue);
    FoldMergesWhileClean(f, Batch(c.threads + [mergedInTurn(queue[0])], false), queue[1..]);
    MergedSplit(queue);
    ThreadsAppend(c.threads, mergedInTurn(queue[0]), seq(|queue[1..]|, i_map requires 0 <= i_map < |queue[1..]| => var q := queue[1..][i_map]; mergedInTurn(q)), seq(|queue|, i_map requires 0 <= i_map < |queue| => var q := queue[i_map]; mergedInTurn(q)));
  }
}

lemma CleanStepOnHead(f: (Batch, Queued) -> Batch, c: Batch, queue: seq<Queued>)
  requires !c.stopped
  requires |queue| > 0
  requires forall d: Batch, i :: 0 <= i < |queue| && !d.stopped ==> f(d, queue[i]) == Batch(d.threads + [mergedInTurn(queue[i])], false)
  ensures Std.Collections.Seq.FoldLeft(f, c, queue) == Std.Collections.Seq.FoldLeft(f, Batch(c.threads + [mergedInTurn(queue[0])], false), queue[1..])
{
  assert f(c, queue[0]) == Batch(c.threads + [mergedInTurn(queue[0])], false);
}

lemma CleanStepOnTail(f: (Batch, Queued) -> Batch, queue: seq<Queued>)
  requires |queue| > 0
  requires forall d: Batch, i :: 0 <= i < |queue| && !d.stopped ==> f(d, queue[i]) == Batch(d.threads + [mergedInTurn(queue[i])], false)
  ensures forall d: Batch, i :: 0 <= i < |queue[1..]| && !d.stopped ==> f(d, queue[1..][i]) == Batch(d.threads + [mergedInTurn(queue[1..][i])], false)
{
  forall e: Batch, i | 0 <= i < |queue[1..]| && !e.stopped ensures f(e, queue[1..][i]) == Batch(e.threads + [mergedInTurn(queue[1..][i])], false) {
    assert queue[1..][i] == queue[i + 1];
  }
}

lemma MergedSplit(queue: seq<Queued>)
  requires |queue| > 0
  ensures seq(|queue|, i_map requires 0 <= i_map < |queue| => var q := queue[i_map]; mergedInTurn(q)) == [mergedInTurn(queue[0])] + seq(|queue[1..]|, i_map requires 0 <= i_map < |queue[1..]| => var q := queue[1..][i_map]; mergedInTurn(q))
{
  var tail := queue[1..];
  var later := seq(|tail|, i_map requires 0 <= i_map < |tail| => var q := tail[i_map]; mergedInTurn(q));
  var all := seq(|queue|, i_map requires 0 <= i_map < |queue| => var q := queue[i_map]; mergedInTurn(q));
  forall i | 0 <= i < |all| ensures ([mergedInTurn(queue[0])] + later)[i] == all[i] {
    if i > 0 {
      assert ([mergedInTurn(queue[0])] + later)[i] == later[i - 1];
      assert tail[i - 1] == queue[i];
    }
  }
  assert [mergedInTurn(queue[0])] + later == all;
}

lemma {:induction false} FoldLeavesAfterStopping(f: (Batch, Queued) -> Batch, c: Batch, rest: seq<Queued>)
  requires c.stopped
  requires forall d: Batch, i :: 0 <= i < |rest| && d.stopped ==> f(d, rest[i]) == Batch(d.threads + [rest[i].thread], true)
  ensures Std.Collections.Seq.FoldLeft(f, c, rest) == Batch(c.threads + seq(|rest|, i_map requires 0 <= i_map < |rest| => var q := rest[i_map]; q.thread), true)
  decreases |rest|
{
  if |rest| == 0 {
    assert c.threads + seq(|rest|, i_map requires 0 <= i_map < |rest| => var q := rest[i_map]; q.thread) == c.threads;
  } else {
    StoppedStepOnHead(f, c, rest);
    StoppedStepOnTail(f, rest);
    FoldLeavesAfterStopping(f, Batch(c.threads + [rest[0].thread], true), rest[1..]);
    ThreadsSplit(rest);
    ThreadsAppend(c.threads, rest[0].thread, seq(|rest[1..]|, i_map requires 0 <= i_map < |rest[1..]| => var q := rest[1..][i_map]; q.thread), seq(|rest|, i_map requires 0 <= i_map < |rest| => var q := rest[i_map]; q.thread));
  }
}

lemma StoppedStepOnHead(f: (Batch, Queued) -> Batch, c: Batch, rest: seq<Queued>)
  requires c.stopped
  requires |rest| > 0
  requires forall d: Batch, i :: 0 <= i < |rest| && d.stopped ==> f(d, rest[i]) == Batch(d.threads + [rest[i].thread], true)
  ensures Std.Collections.Seq.FoldLeft(f, c, rest) == Std.Collections.Seq.FoldLeft(f, Batch(c.threads + [rest[0].thread], true), rest[1..])
{
  assert f(c, rest[0]) == Batch(c.threads + [rest[0].thread], true);
}

lemma ThreadsAppend(a: seq<Thread>, x: Thread, later: seq<Thread>, all: seq<Thread>)
  requires all == [x] + later
  ensures a + [x] + later == a + all
{
}

lemma StoppedStepOnTail(f: (Batch, Queued) -> Batch, rest: seq<Queued>)
  requires |rest| > 0
  requires forall d: Batch, i :: 0 <= i < |rest| && d.stopped ==> f(d, rest[i]) == Batch(d.threads + [rest[i].thread], true)
  ensures forall d: Batch, i :: 0 <= i < |rest[1..]| && d.stopped ==> f(d, rest[1..][i]) == Batch(d.threads + [rest[1..][i].thread], true)
{
  forall e: Batch, i | 0 <= i < |rest[1..]| && e.stopped ensures f(e, rest[1..][i]) == Batch(e.threads + [rest[1..][i].thread], true) {
    assert rest[1..][i] == rest[i + 1];
  }
}

lemma ThreadsSplit(rest: seq<Queued>)
  requires |rest| > 0
  ensures seq(|rest|, i_map requires 0 <= i_map < |rest| => var q := rest[i_map]; q.thread) == [rest[0].thread] + seq(|rest[1..]|, i_map requires 0 <= i_map < |rest[1..]| => var q := rest[1..][i_map]; q.thread)
{
  var tail := rest[1..];
  var later := seq(|tail|, i_map requires 0 <= i_map < |tail| => var q := tail[i_map]; q.thread);
  var all := seq(|rest|, i_map requires 0 <= i_map < |rest| => var q := rest[i_map]; q.thread);
  forall i | 0 <= i < |all| ensures ([rest[0].thread] + later)[i] == all[i] {
    if i > 0 {
      assert ([rest[0].thread] + later)[i] == later[i - 1];
      assert tail[i - 1] == rest[i];
    }
  }
  assert [rest[0].thread] + later == all;
}

lemma {:induction false} FoldOverConcat(f: (Batch, Queued) -> Batch, c: Batch, xs: seq<Queued>, ys: seq<Queued>)
  ensures Std.Collections.Seq.FoldLeft(f, c, xs + ys) == Std.Collections.Seq.FoldLeft(f, Std.Collections.Seq.FoldLeft(f, c, xs), ys)
  decreases |xs|
{
  if |xs| > 0 {
    assert (xs + ys)[0] == xs[0];
    assert (xs + ys)[1..] == xs[1..] + ys;
    FoldOverConcat(f, f(c, xs[0]), xs[1..], ys);
  } else {
    assert xs + ys == ys;
  }
}

lemma MergeStepWhileClean(queue: seq<Queued>)
  requires forall q :: q in queue ==> !cannotMerge(q)
  ensures forall d: Batch, i :: 0 <= i < |queue| && !d.stopped ==> ((b: Batch, q: Queued) => (if (b.stopped || !(canMergeReady(q.thread, Actor.Person))) then b.(threads := (b.threads + [q.thread])) else (if q.mergesCleanly then b.(threads := (b.threads + [mergeReady(q.thread, Actor.Person)])) else Batch((b.threads + [q.thread.(cantMerge := true)]), true))))(d, queue[i]) == Batch(d.threads + [mergedInTurn(queue[i])], false)
{
  forall d: Batch, i | 0 <= i < |queue| && !d.stopped
    ensures ((b: Batch, q: Queued) => (if (b.stopped || !(canMergeReady(q.thread, Actor.Person))) then b.(threads := (b.threads + [q.thread])) else (if q.mergesCleanly then b.(threads := (b.threads + [mergeReady(q.thread, Actor.Person)])) else Batch((b.threads + [q.thread.(cantMerge := true)]), true))))(d, queue[i]) == Batch(d.threads + [mergedInTurn(queue[i])], false)
  {
    assert queue[i] in queue;
  }
}

lemma MergeStepAfterStopping(rest: seq<Queued>)
  ensures forall d: Batch, i :: 0 <= i < |rest| && d.stopped ==> ((b: Batch, q: Queued) => (if (b.stopped || !(canMergeReady(q.thread, Actor.Person))) then b.(threads := (b.threads + [q.thread])) else (if q.mergesCleanly then b.(threads := (b.threads + [mergeReady(q.thread, Actor.Person)])) else Batch((b.threads + [q.thread.(cantMerge := true)]), true))))(d, rest[i]) == Batch(d.threads + [rest[i].thread], true)
{
}

lemma lawMergeAllReadyStopsAtTheFirstThatCannotMerge_ensures(queue: seq<Queued>, stuck: Queued, rest: seq<Queued>)
  ensures (lawMergeAllReadyStopsAtTheFirstThatCannotMerge(queue, stuck, rest) == true)
{
  if forall q :: q in queue ==> !cannotMerge(q) {
    MergeStepWhileClean(queue);
    FoldMergesWhileClean((b: Batch, q: Queued) => (if (b.stopped || !(canMergeReady(q.thread, Actor.Person))) then b.(threads := (b.threads + [q.thread])) else (if q.mergesCleanly then b.(threads := (b.threads + [mergeReady(q.thread, Actor.Person)])) else Batch((b.threads + [q.thread.(cantMerge := true)]), true))), noneMergedYet, queue);
    assert noneMergedYet.threads + seq(|queue|, i_map requires 0 <= i_map < |queue| => var q := queue[i_map]; mergedInTurn(q)) == seq(|queue|, i_map requires 0 <= i_map < |queue| => var q := queue[i_map]; mergedInTurn(q));
    if cannotMerge(stuck) {
      var clean := Std.Collections.Seq.FoldLeft((b: Batch, q: Queued) => (if (b.stopped || !(canMergeReady(q.thread, Actor.Person))) then b.(threads := (b.threads + [q.thread])) else (if q.mergesCleanly then b.(threads := (b.threads + [mergeReady(q.thread, Actor.Person)])) else Batch((b.threads + [q.thread.(cantMerge := true)]), true))), noneMergedYet, queue);
      FoldOverConcat((b: Batch, q: Queued) => (if (b.stopped || !(canMergeReady(q.thread, Actor.Person))) then b.(threads := (b.threads + [q.thread])) else (if q.mergesCleanly then b.(threads := (b.threads + [mergeReady(q.thread, Actor.Person)])) else Batch((b.threads + [q.thread.(cantMerge := true)]), true))), noneMergedYet, queue + [stuck], rest);
      FoldOverConcat((b: Batch, q: Queued) => (if (b.stopped || !(canMergeReady(q.thread, Actor.Person))) then b.(threads := (b.threads + [q.thread])) else (if q.mergesCleanly then b.(threads := (b.threads + [mergeReady(q.thread, Actor.Person)])) else Batch((b.threads + [q.thread.(cantMerge := true)]), true))), noneMergedYet, queue, [stuck]);
      var stopped := Batch(clean.threads + [stuck.thread.(cantMerge := true)], true);
      assert Std.Collections.Seq.FoldLeft((b: Batch, q: Queued) => (if (b.stopped || !(canMergeReady(q.thread, Actor.Person))) then b.(threads := (b.threads + [q.thread])) else (if q.mergesCleanly then b.(threads := (b.threads + [mergeReady(q.thread, Actor.Person)])) else Batch((b.threads + [q.thread.(cantMerge := true)]), true))), clean, [stuck]) == stopped;
      MergeStepAfterStopping(rest);
      FoldLeavesAfterStopping((b: Batch, q: Queued) => (if (b.stopped || !(canMergeReady(q.thread, Actor.Person))) then b.(threads := (b.threads + [q.thread])) else (if q.mergesCleanly then b.(threads := (b.threads + [mergeReady(q.thread, Actor.Person)])) else Batch((b.threads + [q.thread.(cantMerge := true)]), true))), stopped, rest);
    }
  }
}
