# Side-Effects Review — Group: a cross-model review on a busy machine waits for a model slot and names a full slot cap

**Version / slug:** `group-review-capacity-not-timeout`

**Change class:** correction — corrects: observed: the spec-converge cross-model review reported "degraded: timeout" after about 6 seconds, twice, even with --timeout-ms 600000, while a direct codex exec worked — surface: a review waits for a host model slot up to its review budget, and a refused slot is classed capacity-unavailable, not timeout

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/core/crossModelReviewer.ts, src/core/SpawnCapIntelligenceProvider.ts, src/core/hostSpawnSemaphore.ts, src/core/intelligenceProviderFactory.ts, skills/spec-converge/scripts/cross-model-review.mjs and two unit tests | review-capacity-not-timeout.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.
- **Install:** ordinary update.

## Self-action
unbounded-self-action: none; the existing bounded slot poll gets a deadline equal to the review budget.

## Signal vs authority
No authority added; the class is a label in the review result.

## Multi-machine posture
machine-local BY DESIGN: the spawn cap counts model processes on one machine, and a review waits on the machine that runs it.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the CMT-5202 cases, the Queue Pace note of 2026-12-20 and the spawn-cap code
- **Found:** `llmErrorClass.ts` already classes this message as `capacity` for other callers
- **Differs:** the review classifier had its own word match and never checked for it

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.
