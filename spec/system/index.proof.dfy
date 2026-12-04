lemma verifyEmail_ensures(s: System)
  ensures (inv(s) ==> canVerifyEmail(s) ==> alwaysEveryAwakeBoxHoldsALiveLease(verifyEmail(s)))
  ensures (inv(s) ==> canVerifyEmail(s) ==> alwaysNoLeaseReachesPastAQuantum(verifyEmail(s)))
  ensures (inv(s) ==> canVerifyEmail(s) ==> alwaysStoppedExactlyWhenItMayNotWork(verifyEmail(s)))
  ensures (inv(s) ==> canVerifyEmail(s) ==> alwaysLeasesEndWithinAQuantumOfAStop(verifyEmail(s)))
  ensures (inv(s) ==> canVerifyEmail(s) ==> alwaysNothingAwakeAQuantumAfterAStop(verifyEmail(s)))
  ensures (inv(s) ==> canVerifyEmail(s) ==> alwaysEachReadingCountedOnce(verifyEmail(s)))
  ensures (inv(s) ==> canVerifyEmail(s) ==> alwaysAReadingCoversAtMostAQuantum(verifyEmail(s)))
  ensures (inv(s) ==> canVerifyEmail(s) ==> alwaysAStopCostsAtMostThreeQuantaABox(verifyEmail(s)))
  ensures (inv(s) ==> canVerifyEmail(s) ==> alwaysAbsorbedWithinThreeQuantaABox(verifyEmail(s)))
  ensures (inv(s) ==> canVerifyEmail(s) ==> alwaysEachPartKeepsItsRules(verifyEmail(s)))
{
  if inv(s) && canVerifyEmail(s) {
    StopFollowsTheParts(billing_verifyEmail(s.wallet), s.org, s);
  }
}

lemma addCard_ensures(s: System, card: int)
  ensures (inv(s) ==> canAddCard(s, card) ==> alwaysEveryAwakeBoxHoldsALiveLease(addCard(s, card)))
  ensures (inv(s) ==> canAddCard(s, card) ==> alwaysNoLeaseReachesPastAQuantum(addCard(s, card)))
  ensures (inv(s) ==> canAddCard(s, card) ==> alwaysStoppedExactlyWhenItMayNotWork(addCard(s, card)))
  ensures (inv(s) ==> canAddCard(s, card) ==> alwaysLeasesEndWithinAQuantumOfAStop(addCard(s, card)))
  ensures (inv(s) ==> canAddCard(s, card) ==> alwaysNothingAwakeAQuantumAfterAStop(addCard(s, card)))
  ensures (inv(s) ==> canAddCard(s, card) ==> alwaysEachReadingCountedOnce(addCard(s, card)))
  ensures (inv(s) ==> canAddCard(s, card) ==> alwaysAReadingCoversAtMostAQuantum(addCard(s, card)))
  ensures (inv(s) ==> canAddCard(s, card) ==> alwaysAStopCostsAtMostThreeQuantaABox(addCard(s, card)))
  ensures (inv(s) ==> canAddCard(s, card) ==> alwaysAbsorbedWithinThreeQuantaABox(addCard(s, card)))
  ensures (inv(s) ==> canAddCard(s, card) ==> alwaysEachPartKeepsItsRules(addCard(s, card)))
{
  if inv(s) && canAddCard(s, card) {
    StopFollowsTheParts(billing_replaceCard(s.wallet, card, identity_Role.Owner), s.org, s);
  }
}

lemma topUp_ensures(s: System, amount: int)
  ensures (inv(s) ==> canTopUp(s, amount) ==> alwaysEveryAwakeBoxHoldsALiveLease(topUp(s, amount)))
  ensures (inv(s) ==> canTopUp(s, amount) ==> alwaysNoLeaseReachesPastAQuantum(topUp(s, amount)))
  ensures (inv(s) ==> canTopUp(s, amount) ==> alwaysStoppedExactlyWhenItMayNotWork(topUp(s, amount)))
  ensures (inv(s) ==> canTopUp(s, amount) ==> alwaysLeasesEndWithinAQuantumOfAStop(topUp(s, amount)))
  ensures (inv(s) ==> canTopUp(s, amount) ==> alwaysNothingAwakeAQuantumAfterAStop(topUp(s, amount)))
  ensures (inv(s) ==> canTopUp(s, amount) ==> alwaysEachReadingCountedOnce(topUp(s, amount)))
  ensures (inv(s) ==> canTopUp(s, amount) ==> alwaysAReadingCoversAtMostAQuantum(topUp(s, amount)))
  ensures (inv(s) ==> canTopUp(s, amount) ==> alwaysAStopCostsAtMostThreeQuantaABox(topUp(s, amount)))
  ensures (inv(s) ==> canTopUp(s, amount) ==> alwaysAbsorbedWithinThreeQuantaABox(topUp(s, amount)))
  ensures (inv(s) ==> canTopUp(s, amount) ==> alwaysEachPartKeepsItsRules(topUp(s, amount)))
{
  if inv(s) && canTopUp(s, amount) {
    StopFollowsTheParts(billing_topUp(s.wallet, amount, identity_Role.Owner), s.org, s);
  }
}

lemma changeCap_ensures(s: System, cap: int)
  ensures (inv(s) ==> canChangeCap(s, cap) ==> alwaysEveryAwakeBoxHoldsALiveLease(changeCap(s, cap)))
  ensures (inv(s) ==> canChangeCap(s, cap) ==> alwaysNoLeaseReachesPastAQuantum(changeCap(s, cap)))
  ensures (inv(s) ==> canChangeCap(s, cap) ==> alwaysStoppedExactlyWhenItMayNotWork(changeCap(s, cap)))
  ensures (inv(s) ==> canChangeCap(s, cap) ==> alwaysLeasesEndWithinAQuantumOfAStop(changeCap(s, cap)))
  ensures (inv(s) ==> canChangeCap(s, cap) ==> alwaysNothingAwakeAQuantumAfterAStop(changeCap(s, cap)))
  ensures (inv(s) ==> canChangeCap(s, cap) ==> alwaysEachReadingCountedOnce(changeCap(s, cap)))
  ensures (inv(s) ==> canChangeCap(s, cap) ==> alwaysAReadingCoversAtMostAQuantum(changeCap(s, cap)))
  ensures (inv(s) ==> canChangeCap(s, cap) ==> alwaysAStopCostsAtMostThreeQuantaABox(changeCap(s, cap)))
  ensures (inv(s) ==> canChangeCap(s, cap) ==> alwaysAbsorbedWithinThreeQuantaABox(changeCap(s, cap)))
  ensures (inv(s) ==> canChangeCap(s, cap) ==> alwaysEachPartKeepsItsRules(changeCap(s, cap)))
{
  if inv(s) && canChangeCap(s, cap) {
    StopFollowsTheParts(billing_changeCap(s.wallet, cap, identity_Role.Owner), s.org, s);
  }
}

lemma spendElsewhere_ensures(s: System, cost: int)
  ensures (inv(s) ==> canSpendElsewhere(s, cost) ==> alwaysEveryAwakeBoxHoldsALiveLease(spendElsewhere(s, cost)))
  ensures (inv(s) ==> canSpendElsewhere(s, cost) ==> alwaysNoLeaseReachesPastAQuantum(spendElsewhere(s, cost)))
  ensures (inv(s) ==> canSpendElsewhere(s, cost) ==> alwaysStoppedExactlyWhenItMayNotWork(spendElsewhere(s, cost)))
  ensures (inv(s) ==> canSpendElsewhere(s, cost) ==> alwaysLeasesEndWithinAQuantumOfAStop(spendElsewhere(s, cost)))
  ensures (inv(s) ==> canSpendElsewhere(s, cost) ==> alwaysNothingAwakeAQuantumAfterAStop(spendElsewhere(s, cost)))
  ensures (inv(s) ==> canSpendElsewhere(s, cost) ==> alwaysEachReadingCountedOnce(spendElsewhere(s, cost)))
  ensures (inv(s) ==> canSpendElsewhere(s, cost) ==> alwaysAReadingCoversAtMostAQuantum(spendElsewhere(s, cost)))
  ensures (inv(s) ==> canSpendElsewhere(s, cost) ==> alwaysAStopCostsAtMostThreeQuantaABox(spendElsewhere(s, cost)))
  ensures (inv(s) ==> canSpendElsewhere(s, cost) ==> alwaysAbsorbedWithinThreeQuantaABox(spendElsewhere(s, cost)))
  ensures (inv(s) ==> canSpendElsewhere(s, cost) ==> alwaysEachPartKeepsItsRules(spendElsewhere(s, cost)))
{
  if inv(s) && canSpendElsewhere(s, cost) {
    ChargeKeepsTheWalletsRules(s.wallet, cost, false);
    StopFollowsTheParts(billing_charge(s.wallet, cost, billing__prices_Meter.Building, false), s.org, s);
  }
}

lemma suspend_ensures(s: System)
  ensures (inv(s) ==> canSuspend(s) ==> alwaysEveryAwakeBoxHoldsALiveLease(suspend(s)))
  ensures (inv(s) ==> canSuspend(s) ==> alwaysNoLeaseReachesPastAQuantum(suspend(s)))
  ensures (inv(s) ==> canSuspend(s) ==> alwaysStoppedExactlyWhenItMayNotWork(suspend(s)))
  ensures (inv(s) ==> canSuspend(s) ==> alwaysLeasesEndWithinAQuantumOfAStop(suspend(s)))
  ensures (inv(s) ==> canSuspend(s) ==> alwaysNothingAwakeAQuantumAfterAStop(suspend(s)))
  ensures (inv(s) ==> canSuspend(s) ==> alwaysEachReadingCountedOnce(suspend(s)))
  ensures (inv(s) ==> canSuspend(s) ==> alwaysAReadingCoversAtMostAQuantum(suspend(s)))
  ensures (inv(s) ==> canSuspend(s) ==> alwaysAStopCostsAtMostThreeQuantaABox(suspend(s)))
  ensures (inv(s) ==> canSuspend(s) ==> alwaysAbsorbedWithinThreeQuantaABox(suspend(s)))
  ensures (inv(s) ==> canSuspend(s) ==> alwaysEachPartKeepsItsRules(suspend(s)))
{
  if inv(s) && canSuspend(s) {
    StopFollowsTheParts(s.wallet, identity_suspend(s.org, identity_Role.Staff), s);
  }
}

lemma chargeReading_ensures(s: System, j: int)
  ensures (inv(s) ==> canChargeReading(s, j) ==> alwaysEveryAwakeBoxHoldsALiveLease(chargeReading(s, j)))
  ensures (inv(s) ==> canChargeReading(s, j) ==> alwaysNoLeaseReachesPastAQuantum(chargeReading(s, j)))
  ensures (inv(s) ==> canChargeReading(s, j) ==> alwaysStoppedExactlyWhenItMayNotWork(chargeReading(s, j)))
  ensures (inv(s) ==> canChargeReading(s, j) ==> alwaysLeasesEndWithinAQuantumOfAStop(chargeReading(s, j)))
  ensures (inv(s) ==> canChargeReading(s, j) ==> alwaysNothingAwakeAQuantumAfterAStop(chargeReading(s, j)))
  ensures (inv(s) ==> canChargeReading(s, j) ==> alwaysEachReadingCountedOnce(chargeReading(s, j)))
  ensures (inv(s) ==> canChargeReading(s, j) ==> alwaysAReadingCoversAtMostAQuantum(chargeReading(s, j)))
  ensures (inv(s) ==> canChargeReading(s, j) ==> alwaysAStopCostsAtMostThreeQuantaABox(chargeReading(s, j)))
  ensures (inv(s) ==> canChargeReading(s, j) ==> alwaysAbsorbedWithinThreeQuantaABox(chargeReading(s, j)))
  ensures (inv(s) ==> canChargeReading(s, j) ==> alwaysEachPartKeepsItsRules(chargeReading(s, j)))
{
  if inv(s) && canChargeReading(s, j) {
    var m := msgAt(s, j);
    var rest := s.(net := removeAt0_system(s.net, j));
    var cost := boxAt(s, m.box).pending;
    if reporting(s, m.box) && m.reading == takenOf(s, m.box) + 1 {
      var t := tookOne(m.box, rest);
      if m.box != 0 {
        assert boxAt(s, m.box) == s.box1 && takenOf(s, m.box) == s.taken1;
      }
      assert cost > 0;
      if billing_canCharge(s.wallet, cost, billing__prices_Meter.Building, true) {
        ChargeKeepsTheWalletsRules(t.wallet, cost, true);
        StopFollowsTheParts(billing_charge(t.wallet, cost, billing__prices_Meter.Building, true), t.org, t.(charged := t.charged + cost));
      } else {
        assert s.wallet.projectPaused;
        assert !mayWork(s.wallet, s.org);
      }
    }
  }
}

lemma initialHolds_ensures()
  ensures inv(initialHolds())
{
  assert initialHolds() == initial;
  assert initial.wallet.buildsPaused;
  assert !mayWork(initial.wallet, initial.org);
  InitialLeasesHold();
  InitialReadingsHold();
  InitialStopHolds();
  InitialPartsHold();
}

lemma ChargeKeepsTheWalletsRules(w: billing_Wallet, cost: int, inProject: bool)
  requires cost > 0 && billing_alwaysNothingIsNegative(w) && billing_alwaysIncludedUsageWithinWhatWasPaidFor(w)
  ensures billing_alwaysNothingIsNegative(billing_charge(w, cost, billing__prices_Meter.Building, inProject))
  ensures billing_alwaysPausedAtTheCap(billing_charge(w, cost, billing__prices_Meter.Building, inProject))
  ensures billing_alwaysIncludedUsageWithinWhatWasPaidFor(billing_charge(w, cost, billing__prices_Meter.Building, inProject))
{
  var held := billing_funds(w);
  assert billing__prices_markup(cost, billing__prices_Meter.Building) >= 0;
  var line := billing__prices_billLine(cost, billing__prices_Meter.Building, held);
  var paid := line.provider + line.markup;
  assert 0 <= paid <= held || paid == 0;
  var fromTrial := billing__prices_atMost(paid, w.trialCredit);
  assert 0 <= fromTrial <= w.trialCredit;
  var fromIncluded := billing__prices_atMost(paid - fromTrial, w.included);
  assert 0 <= fromIncluded <= w.included;
  assert paid - fromTrial - fromIncluded <= w.balance;
}

lemma InitialPartsHold()
  ensures alwaysEachPartKeepsItsRules(initial)
{
  assert initial.wallet == billing_initial;
  assert initial.c0 == containers_initial && initial.c1 == containers_initial;
}

lemma StopFollowsTheParts(w: billing_Wallet, o: identity_Org, s: System)
  requires 0 <= s.now && s.stoppedSince <= s.now
  ensures alwaysStoppedExactlyWhenItMayNotWork(withParts(w, o, s))
{
}

lemma InitialLeasesHold()
  ensures alwaysEveryAwakeBoxHoldsALiveLease(initial) && alwaysNoLeaseReachesPastAQuantum(initial)
  ensures alwaysLeasesEndWithinAQuantumOfAStop(initial) && alwaysNothingAwakeAQuantumAfterAStop(initial)
{
  assert !awake(initial, 0) && !awake(initial, 1);
}

lemma InitialReadingsHold()
  ensures alwaysEachReadingCountedOnce(initial) && alwaysAReadingCoversAtMostAQuantum(initial)
{
  ReadingsHoldAtRest(initial);
}

lemma ReadingsHoldAtRest(s: System)
  requires s.box0 == noBox && s.box1 == noBox && s.taken0 == 0 && s.taken1 == 0
  requires s.charged == 0 && s.absorbed == 0 && s.metered == 0
  ensures alwaysEachReadingCountedOnce(s) && alwaysAReadingCoversAtMostAQuantum(s)
{
  assert !reporting(s, 0) && !reporting(s, 1);
}

lemma InitialStopHolds()
  ensures alwaysStoppedExactlyWhenItMayNotWork(initial)
  ensures alwaysAStopCostsAtMostThreeQuantaABox(initial) && alwaysAbsorbedWithinThreeQuantaABox(initial)
{
  assert initial.wallet == billing_initial;
  StopHoldsAtRest(initial);
}

lemma StopHoldsAtRest(s: System)
  requires s.wallet.buildsPaused && s.now == 0 && s.stoppedSince == 0 && s.absorbedThisStop == 0
  requires s.box0 == noBox && s.box1 == noBox && s.taken0 == 0 && s.taken1 == 0
  ensures alwaysStoppedExactlyWhenItMayNotWork(s)
  ensures alwaysAStopCostsAtMostThreeQuantaABox(s) && alwaysAbsorbedWithinThreeQuantaABox(s)
{
  assert !mayWork(s.wallet, s.org);
  assert !reporting(s, 0) && !reporting(s, 1);
  assert stillOwed(s, 0) == minute * quantum;
  assert stillOwed(s, 1) == minute * quantum;
}
