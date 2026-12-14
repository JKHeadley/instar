# Side-Effects Review — A refused retry-history restore names the failed check (ledger B16, step 1)

**Version / slug:** `local-verify-restore-refusal-cause`

**Change class:** no-behaviour-change — one added field on an existing audit line; no run, restore, credit, admission or setting changes

## Summary of the change

At start, `LocalVerifyService.restoreEqualTreeRetryHistory()` reloads the saved retry history (`flaky-history.json` → `equalTreeRetryHistory`) only when about twenty checks all pass. A refusal wrote one line, `equal-tree-retry-history-restore-refused` with reason `receipt-or-identity-mismatch`, whichever check failed. Every one of six restarts on 12 and 13 Dec refused the restore that way. The history then stayed unknown, and 16 baselines plus the credits for #4631 and #4669 were declined `retry-history-unknown` until a clean local main run.

The refusal condition is unchanged byte for byte. Only after it has refused, a new private `retryHistoryRestoreFailure()` walks the same checks in the same order and returns the first that fails. The local main receipt check is split into its parts so that a new verifier version (`receipt-verifier-version`) and the 2.5 h receipt cap (`receipt-age`, with `receiptAgeMs`) can be told apart. The line keeps its `reason` and adds `failed`.

## Decision points

- Recording only. The helper runs only inside the refusal branch, and its answer is written to the log and never read.
- The head part of `matchingLocalMainReceipt` is left out: it compares the anchor's head with itself.
- One clock reading (`decidedAt`) is taken before the condition and passed both to `matchingLocalMainReceipt` and to the helper. A second reading could cross the 2.5 h cap, or a future-time edge, between the decision and the cause, and name the wrong check (found by Throughput's read).
- `unidentified` is the fallback if the helper and the condition ever disagree. It should never appear; if it does, the two have drifted.
- Step 2, the fix itself, waits until a real restart has named the check (Chief 18:21:26).

## Over-block

None. Nothing new is refused.

## Under-block

None. The restore accepts exactly what it accepted before.

## Signal vs authority

Signal only. No decision reads `failed`.

## Self-action

None.

## Multi-machine posture

Machine-local, like the line it extends.

## Rollback cost

Revert the commit. There is no state, migration or setting to undo.

## Seen before

Searched: "equal-tree-retry-history-restore-refused", "receipt-or-identity-mismatch", "retry-history-unknown", "restoreEqualTreeRetryHistory" (src, tests, upgrades/side-effects, docs/specs; the Studio's Local Verify log for 11 to 13 Dec; 13 Dec 2026).
Found: 2026-12-13, the refusal line, written only in restoreEqualTreeRetryHistory with one lumped reason; it appears twice at every restart on 12 and 13 Dec, and there is no `restored` line. Ledger row B16 names the loss. Today's B40 change, for the main-dispatch deferral, is the same pattern.
Differs: the existing line is kept and given the failed check; nothing else changes.

## Verification and review

- **Unit tests** (tests/unit/localVerify/LocalVerifyService.test.ts, beside the existing restart-restore test, using its lateParent fixture):
  - a restart 3 h later is refused with `failed: receipt-age` and the age;
  - a restart on verifier 2.0.0 is refused with `failed: receipt-verifier-version`;
  - a restart inside the cap on the same version still restores, with no refusal line.
  - a receipt 1 ms inside the cap at decision time, with a later history mismatch and a clock that moves past the cap afterwards, is named `history-anchor-differs`, never `receipt-age`.
- No tests or tsc ran on the Studio. The screen is their first run.

## Second-pass review

**Reviewer:** Throughput (Echo), non-author, 13 Dec 2026 18:25 PT. CONCUR on cb4272f8 for screening. I compared the refusal order and matchingLocalMainReceipt. The head comparison uses the same anchor on both sides. The decision and explanation now share decidedAt. In an isolated helper check a future receipt gave receipt-time-invalid, a receipt one millisecond inside the cap exposed the later history-anchor-differs, and the exact cap gave receipt-age with 9000000 ms. The old reason and refusal criteria remain intact. I read the restart tests. The focused screen still needs to exercise the full service.
