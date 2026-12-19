# Side-Effects Review — keep a run its release was already proven not to touch, and credit an exact tested landing on its own evidence

**Version / slug:** `local-verify-stale-keep-parent-continuity`
**Date:** `2026-12-18`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Scaling the Test Line (non-author)`

**Change class:** correction — corrects: observed: on 18 Dec (#4751) a local PR run that a release commit had already been proven not to touch was retired as stale on a later read, and an exact tested landing was refused 'landing-parent-not-last-green' whenever its parent had not been credited itself, so the full main check ran again — surface: Local Verify (LocalVerifyService): stale-run retire keeps a release-only verdict already proven for the same attempt, and a landing is credited on its own exact evidence while its parent's own pending local result still decides first

**Hashed verifier root:** this changes `src/localVerify/LocalVerifyService.ts`, which is part of the verifier fingerprint. Machines on another fingerprint skip each other as peers until both carry this change, so it ships as a paired update, the M5 first.

## Summary of the change

Two fixes in `src/localVerify/LocalVerifyService.ts`, one commit.

**1. Stale-run keep (#4751).** When protected main moves while a local PR run is going, the run is kept if the move is only a certified release over the run's tested base ("release-only"). On 18 Dec the same attempt and the same tested-base/main pair was first proved release-only, then judged again after a later object read lost the release information. The run was retired as stale and the tested work thrown away, although the landed tree had not changed. A new `staleReleaseProven` map remembers each release-only proof by attempt token, tested base and main, with the release digest and main's tree. When a later read of the same pair has lost the proof but main's tree is unchanged, the run is kept with the reason `release-only-proven-earlier`. Proofs for other attempts are dropped when a new one is recorded.

**2. Parent continuity.** An exact tested landing used to be refused `landing-parent-not-last-green` whenever its parent had not been credited itself. One uncredited landing (a release, or a peer landing past the credit cap) then refused every later landing, the Studio's own passes included, until a full main check ran again. In review 101 (Compass), up to 32.0 of 78.5 main-check machine-minutes were candidates for this; Operations notes that none is demonstrated yet.
- **Part 1:** a landing is credited on its own exact evidence: the exact tested tree must equal the landed tree, the record must be stored under the actual landing parent (or, for a release-carried landing, its tested base through exactly one certified release), from a signed import or an exact local run, with the usual independent baseline and five-credit cap. The parent-is-last-green check is replaced by a continuity snapshot: the last green head seen at the start must be unchanged after the proof and at the health write (new decline `last-green-changed-during-proof`).
  - **Rule A** keeps the old refusal while the parent's own local result is still to come: this machine's own full main run on that parent is running or awaiting its decision (`localFullMainParent`), or a must-run recheck of it is queued (`parentResultPending`). It also covers the commit a certified release sits on (T under R). It is checked at proof entry (the old decline, word for word), after the release lookup and after the proof (`landing-parent-result-pending`), and in the health-write guard.
  - `localFullMainParent` is set when this machine's own full main run starts (not a failure-file rerun, not a peer attempt). It is cleared when that run ends with no record to decide (cancelled, requeued, or a verifier mismatch), or, for a recorded local result, once health is written and the retry is judged, just before the late child credit is tried. A must-run rerun queued by that judgement still holds the landings (`parentResultPending`). A final clear after the work is a backstop.
- **Part 2:** when a parent turns green late and main's head is no longer its direct child (for example, a landing over a release that sits on that parent), a verified PR landing at the head is tried through the same exact proof, with no late-parent evidence adopted (baseline and credit cap apply in full). The owner is rechecked before the proof and after the awaited write (`moved-head-owner-changed-during-child-read`, `moved-head-owner-changed-after-credit`). A release head declines as before.
- **Left out:** a parent checked only on another machine (SEC-113 D2.3).

## Decision-point inventory

1. Whether a stale-run observation retires a run whose same pair was already proven release-only: kept only when main's tree is unchanged.
2. Whether an uncredited parent refuses a landing's credit: only while that parent's own local result is pending (Rule A); otherwise the landing's own exact evidence decides.
3. Whether a late green parent may credit a head that is no longer its direct child: only a verified PR landing, through the ordinary exact proof, under the same owner throughout.

## 1. Over-block

Rule A keeps today's refusal, word for word at proof entry, while the parent's own result is pending. A landing that was refused before is refused for the same reason or credited on exact evidence; nothing that was credited before is now refused, except when the last green head changes during the proof (`last-green-changed-during-proof`), where the old code also declined (`landing-parent-no-longer-last-green`).

## 2. Under-block

Credit still requires the exact tested tree to equal the landed tree, evidence bound to the actual parent (or exactly one certified release), the baseline and the five-credit cap. A parent whose own run is running, deciding, or has a queued must-run recheck decides first, so a child is not credited past a parent that then fails or is refused as a repeat retry. The stale-run keep applies only to the same attempt, the same tested base and main, and an unchanged main tree; a changed tree is judged as before.

## 3. Level-of-abstraction fit

Both fixes sit in the service that already makes the retire and credit decisions, at the points where those decisions are made and written.

## 4. Signal vs authority compliance

No new authority. The credit and retire decisions keep their existing evidence rules; the change narrows when an uncredited parent alone refuses credit and stops a lost read from overturning a proven verdict.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

Fewer repeat full main checks when one landing went uncredited, and fewer thrown-away PR runs after a release. New audit: decline `landing-parent-result-pending`, decline `last-green-changed-during-proof`, event `main-late-green-moved-head-credit`, declines `moved-head-owner-changed-during-child-read` and `moved-head-owner-changed-after-credit`, keep reason `release-only-proven-earlier`, and a `parentContinuity` field on `main-equal-tree-credit` when the relaxation applied.

## 6. External surfaces

None beyond the audit entries above. No route, config key or migration.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local decisions, but the file is a hashed verifier root: until both machines run it, each skips the other as a peer. Shipped as a paired update, the M5 first, without a maintenance fence.

## 8. Rollback cost

Revert the commit. `staleReleaseProven` and `localFullMainParent` live in memory only; nothing is stored. A revert changes the verifier fingerprint back, so it too is a paired update.

## Migration parity

None needed: server code only, picked up on update.

## Unverified, stated plainly

Neither fix has run on a live machine yet. The machine-minute saving is a candidate figure from review 101, not demonstrated. The stale-run fix's own screening sets (rp06e) were never run, so it has no standalone credit; it is screened here together with parent continuity. Unit tests cover the keep, Rule A at each check point, the release-carried case, the moved-head credit and the owner rechecks.

## Seen before

- **Searched:** the local-verify stale-run and main-credit records.
- **Found:** 2026-12-12 (local-pr-stale-base-retire), a stale-base local PR run is retired when main moves; 2026-12-12 (late-merge-parent-credit), a two-parent landing is rechecked after its clean parent finishes; 2026-12-10 (main-verification-chain-heals-after-parent-green), main verification reuse after a parent goes green.
- **Differs:** those retire stale runs and credit after a parent goes green; this keeps a run whose release was already proven not to touch it, and credits an exact tested landing on its own evidence unless the parent's own result is still to come.

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. Yes to parts 1 and 2 and no to a part 3 (108e869e); holds on pc1 (c6e92413) and pc2 (90cdc829) were fixed; CONCUR on pc3 plus one line (9d084ae0), pc6 (1ed542b7) and pc7 (680113fc). Ladder Operations concurred on the screen inputs and readiness (bb190da2, 064a1ef4, 43f26781, eda4fa13).
