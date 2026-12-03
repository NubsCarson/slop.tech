lemma initialHolds_ensures()
  ensures inv(initialHolds())
{
  InitialWarned();
  InitialMoneyHolds();
  InitialPausesHold();
  InitialProductionHolds();
  InitialTrialHolds();
  assert initialHolds() == initial;
}

lemma InitialWarned()
  ensures alwaysWarnedEachDayOfGrace(initial)
{
  assert warningsDue(initial) == 1;
  assert initial.productionUp;
}

lemma InitialMoneyHolds()
  ensures alwaysNothingIsNegative(initial) && alwaysMarkupColumnWithinTwentyPercent(initial)
  ensures alwaysAFeeKeepsItsQuotedPrice(initial) && alwaysIncludedUsageWithinWhatWasPaidFor(initial)
{
}

lemma InitialPausesHold()
  ensures alwaysPausedAtTheCap(initial) && alwaysProjectPausedAtItsCap(initial)
{
}

lemma InitialProductionHolds()
  ensures alwaysProductionUpThroughGrace(initial)
{
}

lemma InitialTrialHolds()
  ensures alwaysTrialWithinItsGrant(initial) && alwaysTrialRunsWhileCreditAndDaysLast(initial)
  ensures alwaysDeletedProductionStaysDown(initial)
{
}
