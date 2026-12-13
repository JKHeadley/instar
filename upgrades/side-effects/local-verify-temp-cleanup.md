# Side-Effects Review — Local Verify reports temporary-folder cleanup failures

**Version / slug:** `local-verify-temp-cleanup`
**Date:** `2026-12-08`
**Author:** `echo-scaling-the-test-line`
**Second-pass reviewer:** `Small Failures (independent source review at tree 74d92fce)`
**Change class:** `Change class: correction — corrects: cleanup errors are silently swallowed in Local Verify — surface: the run log shows which private temporary folder could not be removed`

## Summary of the change

When Local Verify cannot remove one of its run-owned temporary folders or report directory, it records the path and error in the run log. The test verdict and deletion scope stay the same. The change touches the run cleanup loop and its unit test; it adds no new cleanup authority.

## Decision-point inventory

- Run-end cleanup in `src/localVerify/orchestrator.ts` — modified — report a failed existing removal attempt while preserving the already computed verdict.

## 1. Over-block

No block/allow surface — over-block not applicable. A cleanup failure remains non-fatal as before.

## 2. Under-block

No block/allow surface — under-block not applicable. This change does not retry or remove leftovers from previous runs; a leftover remains for a later, explicitly bounded cleanup action.

## 3. Level-of-abstraction fit

This belongs at the run cleanup call site, which knows the path and run context. `SafeFsExecutor` remains the deletion authority. The change does not duplicate its path checks or introduce a second cleaner.

## 4. Signal vs authority compliance

**Required reference:** `docs/signal-vs-authority.md`.

- [x] No — this change produces a signal consumed by existing cleanup and disk-steward processes.

The log entry reports a failed removal; it cannot decide to delete anything else or affect the test verdict.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The cleanup operation already exists; this change records its error.

## 5. Interactions

- **Shadowing:** the cleanup error remains subordinate to the run's test verdict.
- **Double-fire:** each failed path removal emits one log entry from this loop.
- **Recovery:** the path remains available for a later, explicitly bounded cleanup action; no automatic second deletion is added.

## 6. External surfaces

The machine-local Local Verify run log gains `temp-cleanup-failed` entries with a path and error detail. No API, UI, user message, URL, credential, or persistent schema changes. The path may include the machine's temporary root; it does not contain test contents.

## 6b. Operator-surface quality

The event names the failed path and the error so an operator can identify the leftover. No new action or control is introduced.

## 6c. Delight the user

No person-facing surface changes. Operators gain a useful explanation when cleanup leaves disk behind.

## 7. Multi-machine posture (Cross-Machine Coherence)

**Machine-local BY DESIGN:** each Local Verify runner writes its own local run log and cleans its own temporary folders. The log is not a pool-wide state record. It emits no user-facing notice, holds no cross-machine durable state, and generates no URL. No status endpoint changes.

## 8. Rollback cost

Revert the code change and ship a patch. It adds no persistent state and creates no user-visible rollback window. Existing leftover folders remain subject to existing cleanup.

## Conclusion

This correction makes failed temporary-folder removal visible while preserving the test result and existing filesystem authority. One unit test covers failure logging and verdict preservation. The exact-tree Mini screen is pending. The reviewer raised one follow-up, which does not hold this change: protect the existing verdict if writing the new log event itself throws. Owner: Scaling; due 2026-12-09 12:00 PT.

## Second-pass review (if required)

**Reviewer:** Small Failures (reviewed the source change and test at tree 74d92fce; non-author)
**Independent read of the artifact:** Source change concurred; artifact prose was not separately reviewed.

No real-harm blocker. Follow-up only: ensure a failure from `seams.log` cannot replace the existing verdict; owner Scaling, due 2026-12-09 12:00 PT.

## Evidence pointers

Mini screen receipt: pending.

## Class-Closure Declaration (display-only mirror)

Not applicable. This change does not modify an agent-authored prompt, hook, config, skill, or standards text.
