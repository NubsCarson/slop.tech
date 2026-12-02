# PRD and specs

One link between a section of the PRD and a story that implements it. The
PRD says why and the story says what; the link shows whether the two still
agree, and which side has to catch up when they do not.
Why: [PRD, PRD and specs](../product/prd.md#prd-and-specs).

## Story: Edit the PRD and keep the specs in step

> As a builder, I want to edit the PRD in place and see which stories it has
> left behind, so that the specs never quietly disagree with the reason they
> exist.

### A link joins a PRD section and a story, and remembers the versions at which they last agreed

Each end exists or not, and has a version that counts its edits. The section
links to the story and the story links back. A PRD starts with a section
that has no story yet.

```quint
type Link = { section: bool, story: bool, toStory: bool, toSection: bool, prdVersion: int, specVersion: int, prdAt: int, specAt: int }

pure val initial: Link = { section: true, story: false, toStory: false, toSection: false, prdVersion: 1, specVersion: 0, prdAt: 0, specAt: 0 }
```

### A link is in step when both ends are at the versions they were reconciled at; otherwise the PRD is ahead, the spec is ahead, or both moved

```quint
type Standing = InStep | PrdAhead | SpecAhead | BothMoved

pure def linked(l: Link): bool = l.toStory and l.toSection
pure def prdMoved(l: Link): bool = l.prdVersion > l.prdAt
pure def specMoved(l: Link): bool = l.specVersion > l.specAt

pure def standing(l: Link): Standing =
  if (prdMoved(l) and specMoved(l)) BothMoved
  else if (prdMoved(l)) PrdAhead
  else if (specMoved(l)) SpecAhead
  else InStep
```

### Editing a section or a story makes a new version of it, and versions only grow

```quint
pure def canEditPrd(l: Link): bool = l.section
pure def editPrd(l: Link): Link = { ...l, prdVersion: l.prdVersion + 1 }

pure def canEditSpec(l: Link): bool = l.story
pure def editSpec(l: Link): Link = { ...l, specVersion: l.specVersion + 1 }

pure def stepVersionsOnlyGrow(before: Link, after: Link): bool =
  after.prdVersion >= before.prdVersion and after.specVersion >= before.specVersion
```

### Editing the PRD of a link in step marks it PRD ahead, and a spec change marks it spec ahead

```quint
pure def stepPrdEditMarksPrdAhead(before: Link, after: Link): bool =
  (linked(before) and linked(after) and standing(before) == InStep and after.prdVersion > before.prdVersion) implies
    standing(after) == PrdAhead

pure def stepSpecChangeMarksSpecAhead(before: Link, after: Link): bool =
  (linked(before) and linked(after) and standing(before) == InStep and after.specVersion > before.specVersion) implies
    standing(after) == SpecAhead
```

### A mark is cleared by bringing the other side up to date

An agent or a person rewrites the side that is behind. That is a new version
of it, and both ends are then recorded as reconciled where they stand. When
both moved, either side may be the one rewritten.

```quint
pure def canCatchUpStory(l: Link): bool = linked(l) and prdMoved(l)
pure def catchUpStory(l: Link): Link =
  { ...l, specVersion: l.specVersion + 1, prdAt: l.prdVersion, specAt: l.specVersion + 1 }

pure def canCatchUpPrd(l: Link): bool = linked(l) and specMoved(l)
pure def catchUpPrd(l: Link): Link =
  { ...l, prdVersion: l.prdVersion + 1, prdAt: l.prdVersion + 1, specAt: l.specVersion }
```

### A mark is never dismissed: a link comes back in step only when the side that was behind changes

```quint
pure def cleared(before: Link, after: Link): bool =
  linked(before) and linked(after) and standing(before) != InStep and standing(after) == InStep

pure def stepPrdAheadWaitsForTheStory(before: Link, after: Link): bool =
  (cleared(before, after) and standing(before) == PrdAhead) implies after.specVersion > before.specVersion

pure def stepSpecAheadWaitsForThePrd(before: Link, after: Link): bool =
  (cleared(before, after) and standing(before) == SpecAhead) implies after.prdVersion > before.prdVersion

pure def stepBothMovedWaitsForARewrite(before: Link, after: Link): bool =
  (cleared(before, after) and standing(before) == BothMoved) implies
    (after.prdVersion > before.prdVersion or after.specVersion > before.specVersion)
```

### Both ends are reconciled together, at versions they have reached

```quint
pure def alwaysReconciledVersionsWereReached(l: Link): bool =
  0 <= l.prdAt and l.prdAt <= l.prdVersion and 0 <= l.specAt and l.specAt <= l.specVersion

pure def stepReconciledTogether(before: Link, after: Link): bool =
  (after.prdAt != before.prdAt or after.specAt != before.specAt) implies
    (after.prdAt == after.prdVersion and after.specAt == after.specVersion)
```

### Both sides can move before anyone reconciles them, and an edited link can come back in step

```quint
pure def sometimesBothMoved(l: Link): bool = linked(l) and standing(l) == BothMoved

pure def sometimesBackInStep(l: Link): bool =
  linked(l) and standing(l) == InStep and l.prdVersion >= 2 and l.specVersion >= 2
```

## Story: Follow a link both ways

> As anyone reading a project, I want to go from a PRD section to the story
> that implements it and from a story back to its reason, so that I can see
> why every rule exists and what every section has become.

### A section links to its story exactly when the story links back, and a link has both its ends

```quint
pure def alwaysLinkGoesBothWays(l: Link): bool = l.toStory == l.toSection
pure def alwaysLinkHasBothEnds(l: Link): bool = l.toStory implies (l.section and l.story)
```

### A section with no story says so and offers to write one

Writing the story from its section links the two.

```quint
pure def unlinked(l: Link): bool = l.section and not(l.toStory)

pure def canWriteStory(l: Link): bool = l.section and not(l.story)
pure def writeStory(l: Link): Link =
  { ...l, story: true, toStory: true, toSection: true, specVersion: l.specVersion + 1, prdAt: l.prdVersion, specAt: l.specVersion + 1 }

pure def alwaysUnlinkedSectionOffersTheStory(l: Link): bool = unlinked(l) implies canWriteStory(l)
```

### A new link starts in step

```quint
pure def stepNewLinkStartsInStep(before: Link, after: Link): bool =
  (not(linked(before)) and linked(after)) implies standing(after) == InStep
```

### Removing a story removes its link, and its section says again that it has no story

```quint
pure def canRemoveStory(l: Link): bool = l.story
pure def removeStory(l: Link): Link = { ...l, story: false, toStory: false, toSection: false }

pure def stepRemovedStoryTakesItsLink(before: Link, after: Link): bool =
  (before.story and not(after.story)) implies (not(linked(after)) and (after.section implies unlinked(after)))
```

### Removing a section leaves its story, marked as having no reason

```quint
pure def hasNoReason(l: Link): bool = l.story and not(l.toSection)

pure def canRemoveSection(l: Link): bool = l.section
pure def removeSection(l: Link): Link = { ...l, section: false, toStory: false, toSection: false }

pure def stepRemovedSectionLeavesItsStory(before: Link, after: Link): bool =
  (before.section and not(after.section)) implies
    (after.story == before.story and (after.story implies hasNoReason(after)))
```

### A story with no reason gets one when its section is written

Writing a section that is missing makes a new version of the PRD. If a story
is waiting for it, the two are linked, in step. Short of removing the story,
nothing else takes the mark away.

```quint
pure def canWriteSection(l: Link): bool = not(l.section)
pure def writeSection(l: Link): Link =
  { ...l, section: true, toStory: l.story, toSection: l.story, prdVersion: l.prdVersion + 1, prdAt: l.prdVersion + 1, specAt: l.specVersion }
```

### A story can outlive its section, and a section can lose its story

```quint
pure def sometimesStoryWithoutReason(l: Link): bool = hasNoReason(l)
pure def sometimesSectionLostItsStory(l: Link): bool = unlinked(l) and l.specVersion >= 1
```
