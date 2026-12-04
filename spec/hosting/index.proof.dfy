// spec/hosting/index.md, "A rebase is a push, and only a rebase clears its thread's Can't merge mark"
lemma RebaseClearsItsThreadsMark(a: App, thread: int)
  ensures rebase(a, thread).cantMerge == ProofLib.Filter((t: int) => (t != thread), a.cantMerge)
  ensures forall x :: x in rebase(a, thread).cantMerge <==> (x in a.cantMerge && x != thread)
{
  forall x ensures x in ProofLib.Filter((t: int) => (t != thread), a.cantMerge) <==> (x in a.cantMerge && x != thread) {
    ProofLib.FilterMember((t: int) => (t != thread), a.cantMerge, x);
  }
}

lemma rebase_ensures(a: App, thread: int)
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysDeploysAreInThePast(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysEachThreadKeepsItsPreview(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysFailedDeploysAreCounted(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysCantMergeIsUnmerged(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysApprovalIsSound(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysVersionsAreOrdered(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysShippedPassedChecks(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysStoppedProductionIsPausedWithNothingToApprove(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysShippedBeforeData(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysFixedFeesAcceptedFirst(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> alwaysDomainHasItsName(rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepOnlyARebaseClearsCantMerge(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepPreviewExpiresOnlyWhenStale(a, rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepDeployRevives(a, rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepPreviewsStay(a, rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepADeployLeavesOtherThreadsAlone(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepApprovalLastsADay(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepAFailedDeployChangesNothingButSpendsItsApproval(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepAConflictMarksItsThread(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepDeployMergesItsThread(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepProductionNeedsApproval(a, rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepOnlyAReleaseJoinsTheVersionsRun(a, rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepVersionsOnlyGrow(a, rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepDeploysRollbacksAndSecretsAreRecorded(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepRestoresAndDomainsAreRecorded(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepOnlyRecordedChangesAddAnEntry(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepNothingStartsWhileStoppedOrPaused(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepShippedIsKept(a, rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepRestorePointBeforeEveryChange(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepOnlyASwapTakesTheDatabaseBack(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepRollbackKeepsTheDatabase(a, rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepPostgresOnlyWhenAsked(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepSecretsStayInTheirEnvironment(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepARemovedDomainStopsAndEndsItsFee(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepOnlyARemovedDomainEndsItsFee(a, "rebase", rebase(a, thread)))
  ensures (inv(a) ==> canRebase(a, thread) ==> stepDomainServesAfterItsRecord(a, "rebase", rebase(a, thread)))
{
  RebaseClearsItsThreadsMark(a, thread);
}

// spec/hosting/index.md, "An Owner or an Admin removes a secret by name from the preview, from production or from both, as one secret change"
lemma RemoveSecretDropsItsName(a: App, name: string, place: Place, by_: Role)
  ensures forall x :: x in removeSecret(a, name, place, by_).previewSecrets <==> (x in a.previewSecrets && (fromPreview(place) ==> x != name))
  ensures forall x :: x in removeSecret(a, name, place, by_).productionSecrets <==> (x in a.productionSecrets && (fromProduction(place) ==> x != name))
{
  forall x ensures x in ProofLib.Filter((set_x: string) => !((set_x in [name])), a.previewSecrets) <==> (x in a.previewSecrets && x != name) {
    ProofLib.FilterMember((set_x: string) => !((set_x in [name])), a.previewSecrets, x);
  }
  forall x ensures x in ProofLib.Filter((set_x: string) => !((set_x in [name])), a.productionSecrets) <==> (x in a.productionSecrets && x != name) {
    ProofLib.FilterMember((set_x: string) => !((set_x in [name])), a.productionSecrets, x);
  }
}

lemma removeSecret_ensures(a: App, name: string, place: Place, by_: Role)
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysDeploysAreInThePast(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysEachThreadKeepsItsPreview(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysFailedDeploysAreCounted(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysCantMergeIsUnmerged(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysApprovalIsSound(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysVersionsAreOrdered(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysShippedPassedChecks(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysStoppedProductionIsPausedWithNothingToApprove(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysShippedBeforeData(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysFixedFeesAcceptedFirst(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> alwaysDomainHasItsName(removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepOnlyARebaseClearsCantMerge(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepPreviewExpiresOnlyWhenStale(a, removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepDeployRevives(a, removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepPreviewsStay(a, removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepADeployLeavesOtherThreadsAlone(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepApprovalLastsADay(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepAFailedDeployChangesNothingButSpendsItsApproval(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepAConflictMarksItsThread(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepDeployMergesItsThread(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepProductionNeedsApproval(a, removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepOnlyAReleaseJoinsTheVersionsRun(a, removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepVersionsOnlyGrow(a, removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepDeploysRollbacksAndSecretsAreRecorded(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepRestoresAndDomainsAreRecorded(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepOnlyRecordedChangesAddAnEntry(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepNothingStartsWhileStoppedOrPaused(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepShippedIsKept(a, removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepRestorePointBeforeEveryChange(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepOnlyASwapTakesTheDatabaseBack(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepRollbackKeepsTheDatabase(a, removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepPostgresOnlyWhenAsked(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepSecretsStayInTheirEnvironment(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepARemovedDomainStopsAndEndsItsFee(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepOnlyARemovedDomainEndsItsFee(a, "removeSecret", removeSecret(a, name, place, by_)))
  ensures (inv(a) ==> canRemoveSecret(a, name, place, by_) ==> stepDomainServesAfterItsRecord(a, "removeSecret", removeSecret(a, name, place, by_)))
{
  RemoveSecretDropsItsName(a, name, place, by_);
}

// spec/hosting/index.md, "An Owner or an Admin removes a custom domain, which stops serving at once and ends its monthly fee"
lemma RemoveDomainDropsOnlyItsFee(a: App, by_: Role)
  ensures forall x :: x in removeDomain(a, by_).fees <==> (x in a.fees && x != typed2_hosting(FixedFee.DomainFee))
{
  forall x ensures x in ProofLib.Filter((set_x: FixedFee) => !((set_x in [typed2_hosting(FixedFee.DomainFee)])), a.fees) <==> (x in a.fees && x != typed2_hosting(FixedFee.DomainFee)) {
    ProofLib.FilterMember((set_x: FixedFee) => !((set_x in [typed2_hosting(FixedFee.DomainFee)])), a.fees, x);
  }
}

lemma removeDomain_ensures(a: App, by_: Role)
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysDeploysAreInThePast(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysEachThreadKeepsItsPreview(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysFailedDeploysAreCounted(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysCantMergeIsUnmerged(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysApprovalIsSound(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysVersionsAreOrdered(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysShippedPassedChecks(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysStoppedProductionIsPausedWithNothingToApprove(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysShippedBeforeData(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysFixedFeesAcceptedFirst(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> alwaysDomainHasItsName(removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepOnlyARebaseClearsCantMerge(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepPreviewExpiresOnlyWhenStale(a, removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepDeployRevives(a, removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepPreviewsStay(a, removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepADeployLeavesOtherThreadsAlone(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepApprovalLastsADay(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepAFailedDeployChangesNothingButSpendsItsApproval(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepAConflictMarksItsThread(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepDeployMergesItsThread(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepProductionNeedsApproval(a, removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepOnlyAReleaseJoinsTheVersionsRun(a, removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepVersionsOnlyGrow(a, removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepDeploysRollbacksAndSecretsAreRecorded(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepRestoresAndDomainsAreRecorded(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepOnlyRecordedChangesAddAnEntry(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepNothingStartsWhileStoppedOrPaused(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepShippedIsKept(a, removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepRestorePointBeforeEveryChange(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepOnlyASwapTakesTheDatabaseBack(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepRollbackKeepsTheDatabase(a, removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepPostgresOnlyWhenAsked(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepSecretsStayInTheirEnvironment(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepARemovedDomainStopsAndEndsItsFee(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepOnlyARemovedDomainEndsItsFee(a, "removeDomain", removeDomain(a, by_)))
  ensures (inv(a) ==> canRemoveDomain(a, by_) ==> stepDomainServesAfterItsRecord(a, "removeDomain", removeDomain(a, by_)))
{
  RemoveDomainDropsOnlyItsFee(a, by_);
}
