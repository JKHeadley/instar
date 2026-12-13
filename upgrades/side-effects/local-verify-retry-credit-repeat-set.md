# Side-Effects Review — Retry-aware squash credit and repeat-retry guard

**Version / slug:** `local-verify-retry-credit-repeat-set`
**Date:** `2026-12-11`
**Author:** `Echo`
**Second-pass reviewer:** `Scaling the Test Line`
**Change class:** `Change class: correction — corrects: a successful retried full run is treated as unusable evidence even when main accepts the same retry pattern — surface: fewer redundant full main checks while repeat flaky files remain visible and bounded`

## Summary of the change

This extends the existing Local Verify equal-tree credit path and its main baseline rules. A successful, complete, unborrowed change run with a named solo retry may credit only its exact equal-tree landing; the audit retains the retried files and test names, and the credit does not refresh the independent baseline. Main runs and credited change runs add retried files to a process-local set that expires per file after 24 hours. Repeating a file refuses credit or invalidates a main baseline, writes an explicit audit, and signals Small Failures. Only a clean current local main full that establishes a baseline clears the set. Restart or lease change clears the in-memory set and marks history unknown. A compatible ordinary baseline receipt may still be reused for records without retries, but retried change credits and retried main baseline refreshes remain disabled until a clean, complete, current local main full runs. The code and focused tests are in `src/localVerify/LocalVerifyService.ts` and `tests/unit/localVerify/LocalVerifyService.test.ts`; the approved spec and ELI16 companion record the policy.

## Decision-point inventory

- Equal-tree credit eligibility in `LocalVerifyService.maybeCreditEqualTreeMain` — modify — accept named retries only for their exact tested landing, reject repeat files, and audit the compared condition.
- Independent local main baseline in `LocalVerifyService.completeMain` — modify — permit a non-repeating retried green to establish the baseline while preserving `greenMain.notClean`; repeat retries establish none.
- Flaky-test reporting — modify — emit a bounded file-specific signal to Small Failures on repeat, without changing the existing main verdict.

## 1. Over-block

A different test file may retry once in a later run while another file remains in the 24-hour set; that is accepted because the set is keyed by file path. The same file is conservatively refused even if its later failure has an unrelated cause. A lease loss or restart clears the set and makes retry history unknown. Retry-based shortcuts remain off until a clean, complete, current local main full re-establishes known history.

## 2. Under-block

A flaky behavior that moves between different files can avoid a same-file repeat refusal. A retry that passes solo can still conceal an intermittent parallel-only problem for its own landing; this is the explicitly approved bounded reuse, remains named in the audit, and never becomes clean baseline evidence. During unknown history, only records without retries may use the otherwise-compatible ordinary baseline receipt; retry-bearing changes and main runs cannot use the new retry rules until a clean local full runs.

## 3. Level-of-abstraction fit

This belongs in LocalVerifyService, where signed exact-tree evidence, main health, lease generation, cadence, and credit accounting already meet. It reuses `hasCompleteGreenGatingLanes`, retained proof validators, `MainHealth.onVerify`, and the existing signal path rather than adding a second authority or changing test execution.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — the credit decision is an existing deterministic evidence gate; the new flaky report is only a signal to Small Failures.

The code does not classify a test as safe or repair it. It refuses only the already enumerated repeated-file evidence shape and preserves the normal full-run fallback.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. Same file identity inside a rolling time window is an enumerable evidence invariant approved by the Chief; action remains fail-closed to a full local run.

## 5. Interactions

- **Shadowing:** retry comparison occurs after landing, record, verifier, policy, runtime, and complete-lane checks; it cannot make weak evidence eligible.
- **Double-fire:** per-head pending promises still deduplicate health writes. Retry entries are recorded in memory when the main result completes or the changed-run proof reaches its final credit boundary; no retry-history persistence occurs.
- **Races:** baseline generation and the before-commit health guard remain authoritative. A repeat invalidates the baseline generation so an older pending proof cannot spend credit.
- **Startup receipt fallback:** an ordinary saved receipt is reused only when it matches the current local full-run identity and the service is healthy under the same holder. If startup sees the saved last-green head but cannot validate that receipt, the service queues a local full main run with the explicit rerun reason, even if a peer already has that head reserved, because a peer cannot establish this machine’s independent baseline. This prevents release-collapse logic from treating the old watermark as fresh proof. A valid reused receipt still leaves retry history unknown.
- **Feedback loops:** repeat signals are emitted to Small Failures; they do not alter the run outcome or automatically quarantine a test.

## 6. External surfaces

The local audit gains condition-specific comparison data and named retry details, bounded to ten retry entries and twenty failed test names per entry. Existing `greenMain.notClean` continues to expose retried files. No public API, dashboard, user notice, external service, or operator action changes. The retry set is in memory only. There is no new state file, checksum, marker or migration. On restart or lease change the coordinator records retry history as unknown; it can still reuse an otherwise-compatible baseline receipt for records without retries, while retry-bearing changes and retried-main baseline updates remain disabled until a clean, complete, current local main full runs.

## 7. Multi-machine posture

The retry set is **machine-local by design** because it belongs to the active coordinator's local baseline and lease generation. The set is process-local by design and is never persisted or transferred. A process start or lease change begins with unknown history; the retry rules are re-enabled only by a clean, complete, current local main full. Peer PR runs add retry paths only after their signed exact-tree credit succeeds. The active coordinator owns the audit and signal. No user-facing notice, URL, or new status route is added. A different lease holder starts empty and must earn a fresh local baseline.

## 8. Rollback cost

Revert the code and spec changes. No persisted format changes. Restart or lease change makes only retry-history knowledge unknown; an ordinary compatible baseline receipt can still be used for records without retries, and a clean full restores retry-history knowledge. The runtime behavior returns to requiring retry-free records for credit; ordinary full verification remains available throughout.

## Conclusion

The change permits the exact-tree reuse already accepted for a one-time solo retry, keeps that retry visible, and prevents repeated same-file retries from silently becoming either repeated credits or a clean baseline. The full local main fallback and existing five-credit, 24-hour, lease, policy, verifier, and complete-lane checks remain in force. Scaling's whole-tree second pass is pending; the review must confirm both retry-bearing change credits and retried-main baseline updates remain blocked while history is unknown.

## Second-pass review

**Reviewer:** Scaling the Test Line

Scaling the Test Line concurred on exact staged tree `535e22b50c9f75a6fd27c4625fe90b52fa190e7a`. The review confirmed retry history remains unknown after restart or lease loss, retry-bearing credits and baseline refreshes stay blocked until a clean full local main run, repeat files are refused and signaled, and the #4569 replay and boundary cases are covered. The reviewer relied on the reported 273/273 focused run and did not run a suite independently.
