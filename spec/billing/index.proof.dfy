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

lemma makeOrganization_ensures(w: Wallet, hadTrial: bool)
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysNothingIsNegative(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysMarkupColumnWithinTwentyPercent(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysAFeeKeepsItsQuotedPrice(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysIncludedUsageWithinWhatWasPaidFor(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysACardIsOnFileForWhatUsesIt(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysDeclinesAreCounted(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysADeclinedPlanIsUnpaid(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysPausedAtTheCap(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysProjectPausedAtItsCap(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysProductionUpThroughGrace(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysDeletedProductionStaysDown(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysWarnedEachDayOfGrace(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysUnmadeWalletIsAsItStarts(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysTrialRunsWhileCreditAndDaysLast(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> alwaysTrialWithinItsGrant(makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepSpendIsWhatChargesTook(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepFeesAreAcceptedFirst(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepThePlanIsFifteenDollarsABuilder(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepThePlanIsChargedOnlyAtThreeMoments(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepTheNextChargeUsesTheCardOnFile(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepADeclinedCardAddsNothing(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepADeclinedPlanPausesUntilPaid(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepRefundKeepsCredit(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepBalanceMovesOnlyByChargeOrTopUp(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepMoneyChangesAreRecorded(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepDeletedStaysDeletedUntilRestored(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepWarningsAddUpWhileEmpty(w, makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepOnlyThesePaymentsAndANewMonthResumeBuilds(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepAProjectResumesAsEveryoneDoesOrByItsOwnCap(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepOnlyPayingRestartsProduction(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepAlertsNeverGoQuietWithinAMonth(w, "makeOrganization", makeOrganization(w, hadTrial)))
  ensures (inv(w) ==> canMakeOrganization(w, hadTrial) ==> stepTrialOnlyRunsDown(w, "makeOrganization", makeOrganization(w, hadTrial)))
{
  if inv(w) && canMakeOrganization(w, hadTrial) {
    MadeWithoutTrial(w);
    MadeHoldsA(w, hadTrial);
    MadeHoldsB(w, hadTrial);
    MadeHoldsC(w, hadTrial);
    MadeHoldsD(w, hadTrial);
    MadeHoldsE(w, hadTrial);
    MadeHoldsF(w, hadTrial);
    MadeHoldsG(w, hadTrial);
    MadeHoldsH(w, hadTrial);
    MadeWarned(w, hadTrial);
  }
}

lemma MadeWithoutTrial(w: Wallet)
  requires alwaysUnmadeWalletIsAsItStarts(w) && !w.made
  ensures w == initial
  ensures makeOrganization(w, true) == initial.(made := true)
{
  assert w == initial;
}

lemma MadeWithTrial(w: Wallet)
  requires alwaysUnmadeWalletIsAsItStarts(w) && !w.made
  ensures w == initial
  ensures makeOrganization(w, false) == initial.(made := true, trialGranted := true, trialCredit := trialGrant, trialDays := trialLength, recorded := 1, buildsPaused := false, projectPaused := false)
{
  assert w == initial;
}

lemma MadeHoldsA(w: Wallet, hadTrial: bool)
  requires w == initial
  ensures alwaysNothingIsNegative(makeOrganization(w, hadTrial))
  ensures alwaysMarkupColumnWithinTwentyPercent(makeOrganization(w, hadTrial))
  ensures alwaysAFeeKeepsItsQuotedPrice(makeOrganization(w, hadTrial))
  ensures alwaysIncludedUsageWithinWhatWasPaidFor(makeOrganization(w, hadTrial))
{
  if hadTrial {
    MadeWithoutTrial(w);
  } else {
    MadeWithTrial(w);
  }
}

lemma MadeHoldsB(w: Wallet, hadTrial: bool)
  requires w == initial
  ensures alwaysACardIsOnFileForWhatUsesIt(makeOrganization(w, hadTrial))
  ensures alwaysDeclinesAreCounted(makeOrganization(w, hadTrial))
  ensures alwaysADeclinedPlanIsUnpaid(makeOrganization(w, hadTrial))
  ensures alwaysPausedAtTheCap(makeOrganization(w, hadTrial))
{
  if hadTrial {
    MadeWithoutTrial(w);
  } else {
    MadeWithTrial(w);
  }
}

lemma MadeHoldsC(w: Wallet, hadTrial: bool)
  requires w == initial
  ensures alwaysProjectPausedAtItsCap(makeOrganization(w, hadTrial))
  ensures alwaysProductionUpThroughGrace(makeOrganization(w, hadTrial))
  ensures alwaysDeletedProductionStaysDown(makeOrganization(w, hadTrial))
  ensures alwaysUnmadeWalletIsAsItStarts(makeOrganization(w, hadTrial))
{
  if hadTrial {
    MadeWithoutTrial(w);
  } else {
    MadeWithTrial(w);
  }
}

lemma MadeHoldsD(w: Wallet, hadTrial: bool)
  requires w == initial
  ensures alwaysTrialRunsWhileCreditAndDaysLast(makeOrganization(w, hadTrial))
  ensures alwaysTrialWithinItsGrant(makeOrganization(w, hadTrial))
  ensures stepSpendIsWhatChargesTook(w, "makeOrganization", makeOrganization(w, hadTrial))
  ensures stepFeesAreAcceptedFirst(w, "makeOrganization", makeOrganization(w, hadTrial))
{
  if hadTrial {
    MadeWithoutTrial(w);
  } else {
    MadeWithTrial(w);
  }
}

lemma MadeHoldsE(w: Wallet, hadTrial: bool)
  requires w == initial
  ensures stepThePlanIsFifteenDollarsABuilder(w, "makeOrganization", makeOrganization(w, hadTrial))
  ensures stepTheNextChargeUsesTheCardOnFile(w, "makeOrganization", makeOrganization(w, hadTrial))
  ensures stepADeclinedCardAddsNothing(w, "makeOrganization", makeOrganization(w, hadTrial))
  ensures stepADeclinedPlanPausesUntilPaid(w, "makeOrganization", makeOrganization(w, hadTrial))
{
  if hadTrial {
    MadeWithoutTrial(w);
  } else {
    MadeWithTrial(w);
  }
}

lemma MadeHoldsF(w: Wallet, hadTrial: bool)
  requires w == initial
  ensures stepRefundKeepsCredit(w, "makeOrganization", makeOrganization(w, hadTrial))
  ensures stepBalanceMovesOnlyByChargeOrTopUp(w, "makeOrganization", makeOrganization(w, hadTrial))
  ensures stepMoneyChangesAreRecorded(w, "makeOrganization", makeOrganization(w, hadTrial))
  ensures stepDeletedStaysDeletedUntilRestored(w, "makeOrganization", makeOrganization(w, hadTrial))
{
  if hadTrial {
    MadeWithoutTrial(w);
  } else {
    MadeWithTrial(w);
  }
}

lemma MadeHoldsG(w: Wallet, hadTrial: bool)
  requires w == initial
  ensures stepOnlyThesePaymentsAndANewMonthResumeBuilds(w, "makeOrganization", makeOrganization(w, hadTrial))
  ensures stepAProjectResumesAsEveryoneDoesOrByItsOwnCap(w, "makeOrganization", makeOrganization(w, hadTrial))
  ensures stepOnlyPayingRestartsProduction(w, "makeOrganization", makeOrganization(w, hadTrial))
  ensures stepAlertsNeverGoQuietWithinAMonth(w, "makeOrganization", makeOrganization(w, hadTrial))
{
  if hadTrial {
    MadeWithoutTrial(w);
  } else {
    MadeWithTrial(w);
  }
}

lemma MadeHoldsH(w: Wallet, hadTrial: bool)
  requires w == initial
  ensures stepTrialOnlyRunsDown(w, "makeOrganization", makeOrganization(w, hadTrial))
{
  if hadTrial {
    MadeWithoutTrial(w);
  } else {
    MadeWithTrial(w);
  }
}

lemma MadeWarned(w: Wallet, hadTrial: bool)
  requires w == initial
  ensures alwaysWarnedEachDayOfGrace(makeOrganization(w, hadTrial))
  ensures stepWarningsAddUpWhileEmpty(w, makeOrganization(w, hadTrial))
{
  if hadTrial {
    MadeWarnedWithoutTrial(w);
  } else {
    MadeWarnedWithTrial(w);
  }
}

lemma MadeWarnedWithoutTrial(w: Wallet)
  requires w == initial
  ensures alwaysWarnedEachDayOfGrace(makeOrganization(w, true))
  ensures stepWarningsAddUpWhileEmpty(w, makeOrganization(w, true))
{
  MadeWithoutTrial(w);
  var after := makeOrganization(w, true);
  WarnedOnceWhenFreshlyEmpty(w);
  WarnedOnceWhenFreshlyEmpty(after);
  WarningsKeptWhenNotFewer(w, after);
  WarnedWhileUp(after);
}

lemma MadeWarnedWithTrial(w: Wallet)
  requires w == initial
  ensures alwaysWarnedEachDayOfGrace(makeOrganization(w, false))
  ensures stepWarningsAddUpWhileEmpty(w, makeOrganization(w, false))
{
  MadeWithTrial(w);
  var after := makeOrganization(w, false);
  assert funds(after) == trialGrant;
  WarningsKeptWhenFunded(w, after);
  WarnedWhileUp(after);
}

lemma WarnedOnceWhenFreshlyEmpty(x: Wallet)
  requires funds(x) == 0 && x.emptyHours == 0
  ensures warningsDue(x) == 1
{
}

lemma WarningsKeptWhenNotFewer(before: Wallet, after: Wallet)
  requires warningsDue(after) >= warningsDue(before)
  ensures stepWarningsAddUpWhileEmpty(before, after)
{
}

lemma WarningsKeptWhenFunded(before: Wallet, after: Wallet)
  requires funds(after) > 0
  ensures stepWarningsAddUpWhileEmpty(before, after)
{
}

lemma WarnedWhileUp(x: Wallet)
  requires x.productionUp && (funds(x) > 0 || warningsDue(x) >= 1)
  ensures alwaysWarnedEachDayOfGrace(x)
{
}
