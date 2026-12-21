# Side-Effects Review — Group: a release commit landing just before the hand-off no longer throws away a pass

**Version / slug:** `group-release-race-reoffer`

**Change class:** correction — corrects: observed: two passing full runs (#4821 on 2026-12-20, #4914 on 2026-12-21) were thrown away because a release commit landed in the seconds between the pass and the landing hand-off's last read of main — surface: a hand-off declined on a moved main is offered once more through the existing release proof and live checks before any new run is asked for

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/localVerify/LocalVerifyService.ts and tests/unit/localVerify/handoffReadRetry.test.ts | release-race-reoffer.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.
- **Install:** the coordinated verifier install on the Studio and the M5.

## Self-action
unbounded-self-action: none; one re-offer per pull request and head.

## Signal vs authority
No authority added; the re-offer re-enters the existing release proof.

## Multi-machine posture
machine-local BY DESIGN, with the landing lease holder's merge hold; installed on the Studio and the M5 together.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the recurring-causes row 'release' and the landing log since 2026-12-18
- **Found:** release-only moves are already credited when the verifier sees the release before the hand-off
- **Differs:** both losses came at the last read before acting, which had no release check

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.
