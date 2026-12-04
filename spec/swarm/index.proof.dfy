lemma initialHolds_ensures()
  ensures inv(initialHolds())
{
  var g := initialHolds();
  assert alwaysUnplannedIsEmpty(g) by { assert total(g) == 0; }
  assert alwaysChecksFailedAreReadyForReview(g) && alwaysPassedAreReadyForReview(g) && alwaysDoneIsCheckedAndEmpty(g);
  assert alwaysChecksAreOfTheFinalResult(g) && alwaysNeverStuck(g) && alwaysCountsAreNotNegative(g);
  assert alwaysWithinParallelLimit(g) && alwaysOneBranchPerStartedTask(g) && alwaysStoppedRunsNothing(g);
  assert inv(g);
}
