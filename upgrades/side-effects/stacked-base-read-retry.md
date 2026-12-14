# Side-effects review: a failed base read on a stacked hand-off keeps its green for one retry

**Date:** 2026-12-13

**Change class:** correction — corrects: observed: a stacked merge hand-off whose watcher could not read the base (`refused:stacked-base-unreadable`) was treated as a moved base, so one transient GitHub read failure threw away a good green and asked for a whole new verification, while a current-main hand-off with the same kind of failure already gets one retry — surface: the local verifier's merge hand-off for stacked pull requests

**Second-pass reviewer:** `Gemini Support (Echo), non-author; test revision read by Throughput (Echo), non-author`

## Second-pass review

**Reviewer:** Gemini Support (Echo), non-author, 13 Dec 2026 17:29 PT: CONCUR on the stacked-base read retry, tree 8d81c22b: in the hand-off finish handler, refused:stacked-base-unreadable whose candidate expectedBaseSha still equals the observed main arms the one budgeted handoff read retry instead of reverifying; a moved main, a spent budget or any other refusal reverifies as before.

**Reviewer:** Throughput (Echo), non-author, 13 Dec 2026 18:31 PT: CONCUR on the revised tree 19334b96, whose source is unchanged from 8d81c22b; read the updated fixture (all three gating lanes) and the retry assertions. Laptop screen 1062 GREEN on 0132ab83 (62 of 62 handoffReadRetry cases, integration 131/131, e2e 78/78, type check and lint 0).

## ELI16

When a pull request was tested on top of an earlier one that has since landed, the verifier hands it to the merge watcher with proof that the tested files still match. Just before merging, the watcher re-reads main to check nothing moved. If GitHub failed to answer that read even once, the verifier acted as if main had moved and started the whole test run again, which costs many minutes. Now, if main has really not moved, the verifier keeps the passing result and tries the hand-off once more the next time GitHub answers normally for that pull request. Before trying again it redoes the full stacked proof against live main. If main did move, or this pull request already used its one retry, nothing changes: a fresh test run is requested as before.

## What changed

- `src/localVerify/LocalVerifyService.ts`, the hand-off `finish` handler: on `refused:stacked-base-unreadable`, when the stacked candidate's expected base still equals the observed main head and the head's transient budget (`transientHandoffRetried`) is unspent, it calls the existing `armHandoffReadRetry` (with `requireCurrentBase: false`) instead of `requestFreshStaleBase`. Every other case keeps the old call. Six lines of source.
- `tests/unit/localVerify/handoffReadRetry.test.ts`: four cases. Three drive the stacked hand-off directly: kept for the retry on an unmoved main; main moved, fresh verify and no retry; budget already spent, fresh verify and no retry. One runs end to end: a real stacked green fails its base read once, then the next status reconciliation re-proves it and merges.

## How the retry re-enters the stacked path

The stacked candidate is still deleted when the first hand-off fails, as before. When the retry fires (`fireHandoffReadRetry` → `offerMerge(record, false)`), no candidate exists, so `offerMerge` runs `prepareMainBaseHandoff` again. That re-reads live main and, if main differs from the tested base, rebuilds a fresh stacked candidate through `prepareStackedMergeCandidate`: the same health, lease, hold, prospective-tree, base-tree and stability checks as a first offer. It then goes through `startMergeHandoff`, which re-reads main once more before calling the watcher, and the watcher's own `stackedGuardCheck` runs again. Nothing is reused from the failed attempt. If any check fails, today's stale-base repair runs.

## Over-block

None. The change only replaces a fresh verification with a kept green in one narrow case.

## Under-block

The retry cannot merge anything the first offer could not: it rebuilds the proof from scratch and passes every existing guard. Passing `requireCurrentBase: false` is required. With `true`, preparation refuses a stacked record, which would turn the retry into the old fresh verification. The retry is still bounded by the shared per-head budget, the store's lifetime and size bounds, and the existing invalidation checks (lease, superseded record, verifier version, policy).

## Interactions

- The budget is shared with the CI-context retry and the current-main read retry: one extra attempt per pull request head across all causes.
- If the lease is not held when arming, the existing `armHandoffReadRetry` audits `merge-handoff-read-retry-not-armed` and does nothing else, the same as for a current-main read failure. The ordinary watcher can still find the green.
- No new audit events, routes, settings or state files.

## Multi-machine posture

Coordinator only, in memory, like the existing read retry. A restart drops a kept green.

## Seen before

Searched: stacked-base-unreadable | handoff read retry | requestFreshStaleBase stacked
Found: 2026-12-13, #4666 (squash ac3dec64): the current-main read retry (handoffReadRetry.ts) added the one-retry path for current-main hand-offs and lists `stacked-base-unreadable` as a non-retryable answer on the current-main path; the stacked hand-off policy treated `refused:stacked-base-unreadable` the same as `refused:stacked-base-moved`, a policy that dates from 2026-12-11, #4588 (squash 9de6c1af), which introduced the stacked hand-off
Differs: this applies the same one budgeted retry to the stacked path, only while main has not moved, and the retry rebuilds the stacked proof instead of reusing the old candidate

## Rollback

Revert the commit. No state formats, settings or routes change, and kept greens are memory only.
