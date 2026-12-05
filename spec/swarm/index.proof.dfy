lemma initialHolds_ensures()
  ensures inv(initialHolds())
{
  initialInv();
}

lemma initialInv()
  ensures inv(initial)
{
  initialAlwaysA();
  initialAlwaysB();
}

lemma initialFields()
  ensures initial.phase == Draft && initial.limit == 8 && initial.elsewhere == 0 && !initial.suspended && !initial.checked
  ensures initial.blocked == 0 && initial.ready == 0 && initial.running == 0 && initial.retrying == 0 && initial.review == 0
  ensures initial.reviewPassed == 0 && initial.reviewFailed == 0 && initial.cantMerge == 0 && initial.waiting == 0
  ensures initial.stopped == 0 && initial.merged == 0 && initial.dropped == 0 && initial.branches == 0
{
}

lemma initialAlwaysA()
  ensures alwaysUnplannedIsEmpty(initial) && alwaysChecksFailedAreReadyForReview(initial) && alwaysPassedAreReadyForReview(initial)
  ensures alwaysCantMergeAreReadyForReview(initial) && alwaysDoneIsCheckedAndEmpty(initial) && alwaysChecksAreOfTheFinalResult(initial)
{
  initialFields();
}

lemma initialAlwaysB()
  ensures alwaysNeverStuck(initial) && alwaysCountsAreNotNegative(initial) && alwaysLimitIsOneToSixteen(initial)
  ensures alwaysOneBranchPerStartedTask(initial) && alwaysStoppedRunsNothing(initial) && alwaysSuspendedRunsNothing(initial)
{
  initialFields();
}
