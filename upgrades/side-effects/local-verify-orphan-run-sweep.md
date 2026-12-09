# Side-Effects Review — Remove abandoned Local Verify run folders

**Version / slug:** `local-verify-orphan-run-sweep`
**Date:** `2026-12-08`
**Author:** `Scaling the Test Line`
**Second-pass reviewer:** `Echo Bugs`
**Change class:** `Change class: correction — corrects: run folders left behind when a verifier restart interrupts cleanup — surface: old test checkouts no longer accumulate until they threaten Studio disk availability`

## Summary of the change

`src/localVerify/orchestrator.ts` now uses its existing `removeWorktree()` fallback when the pre-run orphan sweep finds a verifier-registered, inactive, non-current run that is not in the kept-failed list. The helper first asks Git to remove the worktree without force; only if Git refuses does it remove that already-guarded scratch path and prune the stale registration. The focused unit test covers that refusal case. `docs/specs/disk-steward.md` and its plain-language overview describe the behavior.

## Decision-point inventory

- `sweepOrphanVerifyRuns` — modify — after the existing name, registration, kept-run and in-use checks, choose the same cleanup helper already used by normal run cleanup.

## 1. Over-block

No relevant live run is rejected: the current run, listed failed runs, unregistered paths, and paths that are busy or have unknown in-use status remain untouched.

## 2. Under-block

If the process-use probe falsely reports an active run as unused, its test output could be removed. The sweep therefore still requires an explicit `false` result; `true` or unknown keeps the path. The focused test retains this rule.

## 3. Level-of-abstraction fit

This belongs in the existing Local Verify sweep. It reuses `removeWorktree()` rather than adding another removal path or background cleaner.

## 4. Signal vs authority compliance

Required reference: [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md).

This is a deterministic cleanup invariant, not a competing-signals decision: remove only a registered verifier run path that is not current, not retained, and explicitly unused. The existing guards retain authority; this change only reuses their approved cleanup primitive.

## 4b. Judgment-point check

No new heuristic at a competing-signals decision point. The removal conditions are structural ownership and liveness invariants.

## 5. Interactions

The sweep runs before a new verify. Normal completion already uses `removeWorktree()`. An unreadable kept-failed list still stops the sweep, and an unknown process-use result still keeps the checkout. The final result continues to log removed and retained paths; a cleanup failure does not fail the verify.

## 6. External surfaces

No user-facing messages, API responses, credentials, or remote systems change. The local run-folder contents are removed only after the existing ownership and use checks pass. No operator-facing action is added. This behavior is machine-local because each verifier clone owns its own temporary run folders; no pool state or status surface changes.

## 7. Multi-machine posture

Machine-local by design: each machine's verifier clone sweeps only its own registered run folders. It emits no notices, adds no durable pool state, creates no URLs, and changes no status surface.

## 8. Rollback cost

Revert this code and spec change. No schema or durable application state changes. Folders removed before rollback are verifier scratch; completed verdicts and retained failures are handled by the existing records and kept-failed list.

## Conclusion

This closes the recurring abandoned-run-folder leak by using the runner's existing safe cleanup helper after the established ownership and liveness checks. Echo Bugs concurred on the source tree and found no real-harm blocker. The focused Mini screen remains queued.

## Second-pass review

**Reviewer:** Echo Bugs (independent non-author)
**Independent read of the artifact: concur**

Concurred on source tree `4f3938b3eade1665eedea1e2465e70983ce3e911`: every keep condition is unchanged; only registered, inactive, unkept verifier scratch reaches the existing cleanup fallback. No named real harm found.

## Evidence pointers

- Reviewer read: Echo Bugs handoff `9c83b5b5-9b35-4469-ab2b-973d65856fdd`, on staged source tree `4f3938b3eade1665eedea1e2465e70983ce3e911`.
- Focused screen: pending from Turns on the Mini.
- Final paperwork tree and trace: pending.

## Class-Closure Declaration

No agent-authored-artifact defect — not applicable. This does not add a self-triggered restart, spawn, notification, retry, or kill controller.
