# Side-Effects Review — a release commit landing just before the hand-off no longer throws away a pass

**Version / slug:** `release-race-reoffer`
**Date:** 2026-12-21
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: two passing full runs (#4821 on 2026-12-20, #4914 on 2026-12-21) were thrown away because a release commit landed in the seconds between the pass and the landing hand-off's last read of main — surface: a hand-off declined on a moved main is offered once more through the existing release proof and live checks before any new run is asked for
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: about twenty lines in one method of `src/localVerify/LocalVerifyService.ts`, undone by a revert.

When a passing run is handed off for landing, the verifier proves the base, then reads main one last time just before acting. If main moved, the hand-off is declined and the change is asked to run again in full. A release commit (`chore: release v... [skip ci]`) lands a few seconds after almost every landing. When it lands in the gap between the proof and that last read, the existing release proof never sees it, and a whole green run is thrown away.

Now a hand-off declined on a moved main (`refused:main-base-moved` from the verifier's own last read, or `current-base-moved` from the hand-off) is offered once more through `offerMerge`, asking for the current base. That offer reads live main again and accepts it only through the existing release proof (a difference made only of certified release commits, any number of them) and the existing live checks: the stability read, main's health, the lease and the hold. Because it asks for the current base, a failed proof never falls back to a stacked candidate. A move by a real change, a failed proof or a second move after the re-offer takes the existing single fresh run exactly as before; an unreadable main inside the re-offer takes the existing budgeted read retry. A retained offer (a green held while main was unhealthy, possibly alongside a main check, or under an operator pause) is not re-offered: it keeps its own restrictions and stays on the existing fresh path.

**Observed:** #4821 (20 Dec) passed on 47f88423; releases 1.3.2269 and 1.3.2270 landed around the hand-off, the second at 01:39:27 UTC, two seconds after credit; a full rerun followed. #4914 (21 Dec) passed at 14:53:03 UTC on ed96c7e6; release 1.3.2318 was committed at 14:53:04; the last read at 14:53:09 saw it; a full rerun of about 20 minutes on the M5 followed. GitHub's comparison shows only the release commit between each tested base and the moved main.

## Decision-point inventory

- **Declined on a moved main** — judgment-candidate within an existing floor: the arbiter is the existing release proof plus the existing live checks inside `offerMerge`; the conservative default is the existing single fresh run; the bound is one re-offer per pull request and head.

## 1. Over-block

None added. A pass that the release proof would have credited a moment earlier is no longer refused.

## 2. Under-block

A pass is never landed on evidence the existing path would refuse: the re-offer runs the full preparation again on the fresh main. A real change on main still forces a new run.

## 3. Level-of-abstraction fit

The release proof already exists in `prepareMainBaseHandoff`; the fault was only that the last-moment refusal went straight to a new run without asking it. The repair routes that one refusal back through the same entry point instead of adding a second proof.

## 4. Signal vs authority compliance

No new authority. The re-offer only re-enters the existing decision; it decides nothing itself.

## 5. Interactions

- **Dispatch:** the re-offer opens its merge hold in the same synchronous step that released the old one, and an open hold already stops every new start, so no queued change can start in between; the fallback run keeps its front mark as before.
- **Read retry:** unchanged. An unreadable main inside the re-offer keeps the green for the existing one read retry, as any offer does.
- **Uncertain action:** a thrown or timed-out hand-off is never re-offered; that path is untouched.
- **Stacked candidates:** the re-offer asks for the current base, so a refused release proof returns before any stacked candidate is tried.
- **Retained offers:** never re-offered; their overlap, supersession, operator and flight checks stay as they are.
- **Memory:** one set of `pr:head` keys, capped at 200 (oldest dropped first).

## 6. External surfaces

One new audit line, `merge-handoff-moved-base-reoffer`, with the pull request, head, reason and the base that was expected.

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local BY DESIGN: the bound lives in the memory of the verifier that holds the landing lease, as the hold itself does. It is a verifier change, so it needs the coordinated install on the Studio and the M5 that every verifier change takes.

## Self-action

unbounded-self-action: none; at most one re-offer per pull request and head, then the existing single fresh run.

## 8. Rollback cost

Revert the commit; a verifier install brings it back.

## Seen before

- **Searched:** the recurring-causes row 'release' and the landing log since 2026-12-18
- **Found:** release-only moves are already credited when the verifier sees the release before the hand-off (#4775 handles several releases in a row)
- **Differs:** both losses happened after that proof, at the last read before acting, which had no release check

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.
