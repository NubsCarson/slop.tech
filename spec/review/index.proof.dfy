lemma CommentAddsOnlyTheCommenter(r: Review, who: int, by_: Actor)
  ensures forall x :: x in comment(r, who, by_).commenters <==> (x in r.commenters || x == who)
{
  forall x ensures x in ProofLib.Filter((set_x: int) => !((set_x in r.commenters)), [who]) <==> (x in [who] && !((x in r.commenters))) {
    ProofLib.FilterMember((set_x: int) => !((set_x in r.commenters)), [who], x);
  }
  assert comment(r, who, by_).commenters == r.commenters + ProofLib.Filter((set_x: int) => !((set_x in r.commenters)), [who]);
}

lemma comment_ensures(r: Review, who: int, by_: Actor)
  ensures (inv(r) ==> canComment(r, who, by_) ==> alwaysCountsMakeSense(comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> alwaysCommentsComeFromReviewers(comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> alwaysRepliesAnswerComments(comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> alwaysOneVerdictEach(comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> stepVersionsAreKept(r, comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> stepNoExpiryNeverExpires(r, comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> stepClosedLinkLetsNothingIn(r, comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> stepNewVersionHasNoVerdicts(r, comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> stepVerdictsStandUntilNewVersion(r, comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> stepResolvedByNewVersion(r, comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> stepCommentsAreKept(r, comment(r, who, by_)))
  ensures (inv(r) ==> canComment(r, who, by_) ==> stepReviewersAreTold(r, comment(r, who, by_), []))
  ensures (inv(r) ==> canComment(r, who, by_) ==> stepNewVersionIsNotYetApproved(r, comment(r, who, by_)))
{
  if inv(r) && canComment(r, who, by_) {
    var after := comment(r, who, by_);
    CommentAddsOnlyTheCommenter(r, who, by_);
    assert who in after.commenters;
    assert who in after.reviewers;
  }
}

lemma ApproveAddsOnlyTheReviewer(r: Review, who: int, onVersion: int, by_: Actor)
  ensures forall x :: x in approve(r, who, onVersion, by_).approvedBy <==> (x in r.approvedBy || x == who)
{
  forall x ensures x in ProofLib.Filter((set_x: int) => !((set_x in r.approvedBy)), [who]) <==> (x in [who] && !((x in r.approvedBy))) {
    ProofLib.FilterMember((set_x: int) => !((set_x in r.approvedBy)), [who], x);
  }
  assert approve(r, who, onVersion, by_).approvedBy == r.approvedBy + ProofLib.Filter((set_x: int) => !((set_x in r.approvedBy)), [who]);
}

lemma approve_ensures(r: Review, who: int, onVersion: int, by_: Actor)
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> alwaysCountsMakeSense(approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> alwaysCommentsComeFromReviewers(approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> alwaysRepliesAnswerComments(approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> alwaysOneVerdictEach(approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> stepVersionsAreKept(r, approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> stepNoExpiryNeverExpires(r, approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> stepClosedLinkLetsNothingIn(r, approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> stepNewVersionHasNoVerdicts(r, approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> stepVerdictsStandUntilNewVersion(r, approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> stepResolvedByNewVersion(r, approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> stepCommentsAreKept(r, approve(r, who, onVersion, by_)))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> stepReviewersAreTold(r, approve(r, who, onVersion, by_), []))
  ensures (inv(r) ==> canApprove(r, who, onVersion, by_) ==> stepNewVersionIsNotYetApproved(r, approve(r, who, onVersion, by_)))
{
  if inv(r) && canApprove(r, who, onVersion, by_) {
    var after := approve(r, who, onVersion, by_);
    ApproveAddsOnlyTheReviewer(r, who, onVersion, by_);
    assert !((who in r.changesBy));
  }
}

lemma WantChangesAddsOnlyTheReviewer(r: Review, who: int, onVersion: int, by_: Actor)
  ensures forall x :: x in wantChanges(r, who, onVersion, by_).changesBy <==> (x in r.changesBy || x == who)
{
  forall x ensures x in ProofLib.Filter((set_x: int) => !((set_x in r.changesBy)), [who]) <==> (x in [who] && !((x in r.changesBy))) {
    ProofLib.FilterMember((set_x: int) => !((set_x in r.changesBy)), [who], x);
  }
  assert wantChanges(r, who, onVersion, by_).changesBy == r.changesBy + ProofLib.Filter((set_x: int) => !((set_x in r.changesBy)), [who]);
}

lemma wantChanges_ensures(r: Review, who: int, onVersion: int, by_: Actor)
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> alwaysCountsMakeSense(wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> alwaysCommentsComeFromReviewers(wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> alwaysRepliesAnswerComments(wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> alwaysOneVerdictEach(wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> stepVersionsAreKept(r, wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> stepNoExpiryNeverExpires(r, wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> stepClosedLinkLetsNothingIn(r, wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> stepNewVersionHasNoVerdicts(r, wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> stepVerdictsStandUntilNewVersion(r, wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> stepResolvedByNewVersion(r, wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> stepCommentsAreKept(r, wantChanges(r, who, onVersion, by_)))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> stepReviewersAreTold(r, wantChanges(r, who, onVersion, by_), []))
  ensures (inv(r) ==> canWantChanges(r, who, onVersion, by_) ==> stepNewVersionIsNotYetApproved(r, wantChanges(r, who, onVersion, by_)))
{
  if inv(r) && canWantChanges(r, who, onVersion, by_) {
    var after := wantChanges(r, who, onVersion, by_);
    WantChangesAddsOnlyTheReviewer(r, who, onVersion, by_);
    assert !((who in r.approvedBy));
  }
}
