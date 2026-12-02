// spec/prd/index.md, "A section with no story says so and offers to write one"; spec/prd/index.md, "Removing a story removes its link and no other, and leaves its section as it was"
lemma WriteStoryIs(s: Section, id: int)
  ensures writeStory(s, id).stories == s.stories + ProofLib.Filter((set_x: int) => !((set_x in s.stories)), [id])
  ensures writeStory(s, id).toStories == s.toStories + ProofLib.Filter((set_x: int) => !((set_x in s.toStories)), [id])
  ensures writeStory(s, id).toSection == s.toSection + ProofLib.Filter((set_x: int) => !((set_x in s.toSection)), [id])
{
}

lemma WriteStoryAddsOne(s: Section, id: int)
  ensures forall x :: x in writeStory(s, id).stories <==> (x in s.stories || x == id)
  ensures forall x :: x in writeStory(s, id).toStories <==> (x in s.toStories || x == id)
  ensures forall x :: x in writeStory(s, id).toSection <==> (x in s.toSection || x == id)
{
  WriteStoryIs(s, id);
  forall x ensures x in writeStory(s, id).stories <==> (x in s.stories || x == id) {
    ProofLib.FilterMember((set_x: int) => !((set_x in s.stories)), [id], x);
  }
  forall x ensures x in writeStory(s, id).toStories <==> (x in s.toStories || x == id) {
    ProofLib.FilterMember((set_x: int) => !((set_x in s.toStories)), [id], x);
  }
  forall x ensures x in writeStory(s, id).toSection <==> (x in s.toSection || x == id) {
    ProofLib.FilterMember((set_x: int) => !((set_x in s.toSection)), [id], x);
  }
}

lemma RemoveStoryIs(s: Section, id: int)
  ensures removeStory(s, id).stories == ProofLib.Filter((set_x: int) => !((set_x in [id])), s.stories)
  ensures removeStory(s, id).toStories == ProofLib.Filter((set_x: int) => !((set_x in [id])), s.toStories)
  ensures removeStory(s, id).toSection == ProofLib.Filter((set_x: int) => !((set_x in [id])), s.toSection)
{
}

lemma RemoveStoryTakesOne(s: Section, id: int)
  ensures forall x :: x in removeStory(s, id).stories <==> (x in s.stories && x != id)
  ensures forall x :: x in removeStory(s, id).toStories <==> (x in s.toStories && x != id)
  ensures forall x :: x in removeStory(s, id).toSection <==> (x in s.toSection && x != id)
{
  RemoveStoryIs(s, id);
  forall x ensures x in removeStory(s, id).stories <==> (x in s.stories && x != id) {
    ProofLib.FilterMember((set_x: int) => !((set_x in [id])), s.stories, x);
  }
  forall x ensures x in removeStory(s, id).toStories <==> (x in s.toStories && x != id) {
    ProofLib.FilterMember((set_x: int) => !((set_x in [id])), s.toStories, x);
  }
  forall x ensures x in removeStory(s, id).toSection <==> (x in s.toSection && x != id) {
    ProofLib.FilterMember((set_x: int) => !((set_x in [id])), s.toSection, x);
  }
}

lemma writeStory_ensures(s: Section, id: int)
  ensures (inv(s) ==> canWriteStory(s, id) ==> alwaysPrdHasAVersion(writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> alwaysReconciledVersionsWereReached(writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> alwaysLinkGoesBothWays(writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> alwaysLinkHasBothEnds(writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> alwaysWrittenSectionLinksItsStories(writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> alwaysSectionWithNoStoryHasNoneWaiting(writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepVersionsOnlyGrow(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepPrdEditMarksPrdAhead(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepSpecChangeMarksSpecAhead(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepPrdAheadWaitsForARewrite(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepSpecAheadWaitsForARewrite(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepReconciledTogether(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepNewPrdVersionReachesEveryStory(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepOneLinkIsReconciledAtATime(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepWrittenStoryStartsInStep(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepRemovedStoryTakesOnlyItsLink(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepRemovedSectionLeavesItsStories(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepWrittenSectionLinksTheWaitingStories(s, writeStory(s, id)))
  ensures (inv(s) ==> canWriteStory(s, id) ==> stepNoReasonWaitsForTheSection(s, writeStory(s, id)))
{
  if inv(s) && canWriteStory(s, id) {
    var after := writeStory(s, id);
    WriteStoryAddsOne(s, id);
  }
}

lemma removeStory_ensures(s: Section, id: int)
  ensures (inv(s) ==> canRemoveStory(s, id) ==> alwaysPrdHasAVersion(removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> alwaysReconciledVersionsWereReached(removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> alwaysLinkGoesBothWays(removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> alwaysLinkHasBothEnds(removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> alwaysWrittenSectionLinksItsStories(removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> alwaysSectionWithNoStoryHasNoneWaiting(removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepVersionsOnlyGrow(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepPrdEditMarksPrdAhead(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepSpecChangeMarksSpecAhead(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepPrdAheadWaitsForARewrite(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepSpecAheadWaitsForARewrite(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepReconciledTogether(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepNewPrdVersionReachesEveryStory(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepOneLinkIsReconciledAtATime(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepWrittenStoryStartsInStep(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepRemovedStoryTakesOnlyItsLink(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepRemovedSectionLeavesItsStories(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepWrittenSectionLinksTheWaitingStories(s, removeStory(s, id)))
  ensures (inv(s) ==> canRemoveStory(s, id) ==> stepNoReasonWaitsForTheSection(s, removeStory(s, id)))
{
  if inv(s) && canRemoveStory(s, id) {
    var after := removeStory(s, id);
    RemoveStoryTakesOne(s, id);
    if |after.stories| > 0 {
      var kept := after.stories[0];
      assert kept in after.stories;
      assert s.written ==> kept in after.toStories;
    }
  }
}
