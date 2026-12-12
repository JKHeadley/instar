# Side-Effects Review — the late clean parent a child credit adopted is written down

**Version / slug:** `late-clean-anchor-durable`
**Date:** `2026-12-12`
**Author:** `Echo`
**Change class:** correction — corrects: observed: the 12 Dec 07:04 PT Studio restart refused the retry history (known:false on disk) and the baseline, because the clean check of 96fbc182 finished after main moved; the fresh-parent credit adopted it for cdb5c3ae in memory only — surface: when the exact child's fresh-parent credit is granted, the parent's full local evidence and a known retry history are saved, so a restart keeps them
**Second-pass reviewers:** Echo Throughput (owns the credit rule) and Echo Identity and Security Levels (this changes what a restarted server finds on disk); both CONCUR on 3f106794, 12 Dec 07:41 and 07:43 PT
**Base:** `f7fe89c695` (main with #4615, group -58, merged 07:37 PT). It was reviewed on `4c3130caed`; `LocalVerifyService.ts` and its test file are byte-identical between the two, so the reviewed diff is unchanged.

## Summary of the change

What a restarted server trusts from disk changes as follows. After a granted fresh-parent credit, the full-evidence anchor and a known retry history may name the late clean parent that credit rested on. There is no other new route to durable state.

Background. The fresh-parent credit adopts a parent main check that finished after main moved as the baseline for the exact child, in memory (`completeMain` parent eligibility → `creditCurrentSquashAfterParentGreen` → `maybeCreditEqualTreeMain(child, info, freshParentGreen=true)`). Disk kept only the plain anchor and `known: false`. So the group-58 credit receipt could not rest on the anchor (`anchorIsBaseline` needs a full anchor), and the restart refused the history.

Scope (Chief 3154365c): the durable write happens ONLY where the existing parent eligibility predicate passed AND the exact child was granted fresh-parent credit.
- `completeMain` keeps the parent's evidence in memory (`lateParentEvidence`: head, finishedAt, clean, credit generation, lease epoch and holder, machine, verifier, policy, node). It does so only when the existing `localParentFullEvidence` predicate passed and a child head is pending. It is cleared when that credit attempt ends.
- `maybeCreditEqualTreeMain`, in the granted `freshParentGreen` branch, calls `adoptLateCleanParent(baseSha, lease)`. That point is after the signed proof, the health write and the lease, generation and head re-checks, and before the baseline reset and the group-58 receipt writer. The call adopts only when all of these hold:
  - the kept evidence names exactly this landing's parent;
  - the generation, lease epoch and holder are unchanged;
  - a lease holding is recorded;
  - the saved plain anchor and the saved local `greenMain` both name that same run (same head and finish time).
- When it adopts: it writes the full anchor for the parent. If the parent was clean, it marks the retry history known with `cleanMain` = the parent; the repeat set is kept, not cleared. It saves trust first. If the anchor cannot be written, it takes the existing failure path (`late-parent-anchor-write-failed`: baseline and full mark dropped, a full check queued), so no history or receipt rests on an anchor that exists only in memory (Identity 030101af). It then persists the history; a failed persist takes the same path. Either failure declines the credit as `late-parent-adoption-persistence-failed`, before the receipt writer.
- In every other case it adopts nothing, audits `main-late-parent-adoption-skipped`, and the credit proceeds exactly as before.
- Eligibility of the child is unchanged: retry-history knowledge is set only after every credit gate has passed, so a retried child refused for unknown history is still refused.

Tier 1 by size (one source file, about +62 −1). v4 adds two lines to group-58's `restoreCreditedMainAtStartup`: it refuses the receipt while a retry-history marker is outstanding, failing closed. Reviewed as Tier 2 because it changes durable trust. Effort: one review round; v1 (c7f0d139) held by both readers for the wider gate, rebuilt here as ruled.

## Write order and crash table (Chief e659ae88)
The parent run's retry-history pending marker is written when the run starts (`beginEqualTreeRetryHistoryAttempt`) and cleared last, by `persistEqualTreeRetryHistory(true, attemptToken)` in `completeMain` after the credit returns. Startup refuses both the history restore and (v4) the credit-receipt restore while that marker exists. The receipt check runs at the start and again after the async GitHub rechecks, before reuse is committed.

| Death after | On disk | Startup on the credited child |
|---|---|---|
| (0) parent finishes, before adoption | plain anchor + greenMain = parent, history not known, marker present, no child receipt | history refused (pending marker); no receipt for the child; one full check |
| (1) full anchor saved | full anchor + greenMain = parent, history not known, marker, no receipt | same: one full check |
| (2) history saved known | as (1) + history known with cleanMain = parent, marker, no receipt | history refused (pending marker); no receipt; one full check |
| (3) child receipt saved | as (2) + receipt (signed-import, credits 1), marker | history refused; receipt refused `retry-history-pending-attempt` (v4); one full check, credits 0 |
| (4) marker cleared | as (3), no marker | history restored; receipt re-proved; credit kept, no check |

A failed write at (1) or (2) takes the existing failure path: the full mark and the receipt are dropped, a full check is queued, and the credit is declined before (3).

## On A ("never downgrade the anchor")
The ineligible-late-run case Identity names is still open in this car. A late run that fails the parent predicate still writes the plain anchor over a prior full one. Keeping the full anchor there would split it from `greenMain`, which `saveGreenMain` moves to that same run, and the next persist would then fail `green-main-anchor-mismatch`. Closing it needs an adjacent change: `saveGreenMain` (shared with flaky isolation) must keep the matching pair for an ineligible run. **Next small car:** keep the anchor and greenMain pair when a local green is not eligible to be the baseline.

## Startup
This car does not change startup. Startup still reuses a full-run receipt only for the exact locally run current head. A credited head is restored only through group-58's credit receipt, which proves its evidence again. This car only gives that receipt the full anchor it needs in the late-parent case. Without that receipt, a credited head pays one clean full check.

## Decision-point inventory
One decision: whether a granted fresh-parent credit also writes the parent's durable evidence. It writes it only under the conditions above.

## 1. Over-block
A new decline is possible: `late-parent-adoption-persistence-failed`, when the history write fails. That is the same fail-closed behaviour as the existing `retry-history-persistence-failed`.

## 2. Under-block
The adoption is skipped (as today) when the saved pair does not name the run, for example after an interrupted write. The cost is one full check at the next restart.

## 3. Level-of-abstraction fit
The write sits at the single point where the live process already decided the parent is the child's baseline.

## 4. Signal vs authority compliance
No new authority. It writes down a decision the existing credit gate already made.

## 5. Interactions
- The group-58 receipt (`saveMainCreditReceipt`) now finds a full anchor, so it is kept for a signed-import credit resting on a late parent.
- Retry-history restore finds a known history and a matching full anchor.
- `persistEqualTreeRetryHistory(true, attemptToken)` later in `completeMain` writes the same state again.
- Verifier version: this file is hashed, so installing it changes the version once. It installs in the Chief's single verifier batch.

## 6. External surfaces
Local state files and two new audit events: `main-late-parent-adopted` and `main-late-parent-adoption-skipped`.

## 7. Multi-machine posture
Machine-local by design (the lead's own trust file and flaky history). A peer-only service never reaches this branch.

## 8. Rollback cost
One revert. Anchors already written stay valid evidence for the reverted code.

## Proof still to run (on the Mini, not the Studio)
1. `tsc` and lint. A narrow strict `tsc` over the two changed files passed on the Studio; lint not run here.
2. `tests/unit/localVerify/LocalVerifyService.test.ts`, whole file. New describe "the 12 Dec morning…" (real SHAs: parent 96fbc182, child cdb5c3ae, PR #4613, signed-import retained):
   - granted credit → `main-late-parent-adopted`, full anchor + matching `greenMain` + known history + receipt credits 1. Restart at the next epoch, same holder → `equal-tree-retry-history-restored`, `main-startup-credit-restored`, no check spawned, credits 1;
   - child mismatch adopts nothing;
   - lease epoch change adopts nothing;
   - lease holder change adopts nothing;
   - run not started on the observed head adopts nothing;
   - retried child on unknown history still refused, adopts nothing;
   - an anchor write failure declines the credit, with no reusable receipt and no known history;
   - a valid receipt plus an outstanding pending marker at restart queues exactly one full check of the child and restores no credit (v4);
   - a retry row seen within 24 hours is kept when the history becomes known.

   Existing group-58 cases cover restart lease continuity and mismatch for the receipt.

## Second-pass review
**Reviewer:** Echo Identity and Security Levels and Echo Increasing Throughput (both non-author, both CONCUR; detail below)
- Echo Identity and Security Levels (non-author), 12 Dec 2026 07:41 PT, CONCUR on exact tree 3f106794 on 4c3130caed (message 7f8d12da). Checked the crash table against the code: the marker refusal at entry and at the final post-await recheck, the interrupted-receipt fixture, and the anchor-write failure gate. Source review only.
- Echo Increasing Throughput (non-author), 12 Dec 2026 07:43 PT, CONCUR on exact tree 3f106794 (message e2e6ec7f). The eligibility and failed-save holds are fixed, and the crash table matches the source. Static read and diff check; the Mini screen is still owed.

The one review round took four trees: c7f0d139 and bd387477 held, b1e05fef held, 3f106794 concurred. This record differs from 3f106794 only by these reviewer lines.
