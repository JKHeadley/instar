# Keep credited main results in order

**Version / slug:** main-green-order

**Change class:** correction — corrects: observed: the older 632b285b pass replaced credit for 60deea50 and forced another full check on 0132ab83 — surface: main health after an overlapping verification

## Summary of the change

The verify service records the completed main run as before. If a different head already has equal-tree credit, replacing its healthy watermark requires positive evidence that the completed commit descends from it. This corrects the post-merge verify path in docs/specs/local-verify-merge-authority.md section 2.

## Seen before

Searched: landing-parent-not-last-green | main-equal-tree-credit | main-record (Studio journal, 13 December 2026)
Found: 2026-12-13, at 16:30:26 the lead credited 60deea50. At 16:51:07 the older pass wrote 632b285b. At 17:02:40 the next comparison refused 60deea50 as the parent and started another main run.
Differs: #4675 and #4676 were waiting for a parent result. The existing recheck after the parent finishes succeeded for #4676. For #4675 it refused missing squash audit proof. Neither is an out-of-order write.

## Decision-point inventory

LocalVerifyService.completeMain captures the credited head before completion can clear the credit set. canAdvanceCreditedMain checks ancestry using the verifier clone, falling back to an exact first parent from commit metadata only when the clone cannot answer. A negative answer stands. The health write checks the observed head, credit generation, health state, red head and previous green again. A stale result cannot start a follow-up credit.

## 1. Over-block

Missing history can keep an older credit in place and require a further full check. A single direct parent can still be proved through commit metadata. The audit event main-green-retained records the reason.

## 2. Under-block

A successful run is still recorded even when its head cannot replace the credited head. A false or missing ancestry result alone never permits replacement. A failing result follows the existing retry and red-state rules.

## 3. Level-of-abstraction fit

Both local and imported main results meet in completeMain. The existing equal-tree proof and the separate clock for local verification retain their own rules.

## 4. Signal vs authority compliance

The audit event describes the decision. No new input can authorize a merge or mark an unfinished parent green.

## 4b. Judgment-point check

Commit relationships and state equality determine the result. Arrival time alone is insufficient.

## 5. Interactions

The local run remains part of the refresh history. A change of observed head during the proof invalidates the write. The existing health callback checks again if red-state recovery had to await a second ancestry read.

## 6. External surfaces

The existing commit lookup can read one commit when local ancestry is unavailable. No new endpoint, setting or external write.

## 7. Multi-machine posture

The coordinator checks its own credit and evidence. Both local and peer completions follow the same ordering check. This verifier change requires coordinated deployment.

## 8. Rollback cost

Revert this patch and redeploy the previous verifier together. No state migration. Out-of-order passes can again lead to redundant checks.

## Second-pass review

**Reviewer:** Gap Fixes (Echo), non-author: CONCUR at 17:15 PT on whole tree c9759a16. A late green on a head that is not a proven descendant of the credited last green now keeps that last green. Ancestry is real in production (bare-clone merge-base, localVerifyWiring.ts:317), with a direct-parent fallback from the same commit metadata. The state is rechecked at the write through onVerify's beforeCommit. 'stale' skips the parent-green credit.

## Evidence pointers

tests/unit/localVerify/LocalVerifyService.test.ts uses the signed landing fixture and checks the audit, current state and persisted main-health.json. Runtime screening is pending.
