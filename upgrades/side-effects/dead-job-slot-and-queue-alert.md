# Side-effects review

## Summary of the change

Add a background queue maintenance check that reconciles tracked job sessions and records stalled queue progress.

## Decision-point inventory

A job session is complete when an authoritative terminal lookup shows it is absent, or all of its panes are dead with terminal status or an absent process. The queue alert requires a nonempty queue beyond the longest local job timeout.

## 1. Over-block

An inconclusive terminal lookup keeps the job in capacity. The queue alert identifies a prolonged blockage for investigation.

## 2. Under-block

A terminal can close its descriptors before exiting. The status-free branch requires an absent process, and every pane must satisfy the terminal check.

## 3. Level-of-abstraction fit

SessionManager owns completion. The scheduler asks it to reconcile and uses the existing admission path to advance the queue.

## 4. Signal vs authority compliance

The alert is a signal for the agent. A confirmed process exit permits the ordinary completion state transition. Current-session identity and machine write eligibility are rechecked before that transition.

## 4b. Judgment-point check

A transient terminal error or ambiguous process observation is insufficient for automatic completion.

## 5. Interactions

The existing completion event wakes queued work. Normal job admission, quota, machine scope, and claim checks still apply. Queue maintenance allows one in-flight pass.

## 6. External surfaces

The scheduler writes an activity event and a server warning for agent investigation.

## 7. Multi-machine posture

Only the running, writable scheduler checks its local queue. The session probe uses the local terminal manager.

## 8. Rollback cost

Revert these changes to return queue wakeups and session completion to their existing cadence. No schema migration is required.

## Conclusion

The automatic transition uses observed process termination. The elapsed-time alert provides a diagnostic when automatic recovery cannot make progress.

## Second-pass review

Concur with the revised side-effects review. The backstop records a retained nonzero exit as failed, uses asynchronous capture, and records the stall as a historical warning and activity event. The production completion listener wakes the existing scheduler queue.

## Class-Closure Declaration

The `unbounded-self-action` defect class is closed by the convergence guard in `tests/unit/self-action-convergence.test.ts`. There is one maintenance pass in flight and one stall record per queue episode. Confirmed dead sessions leave the running set through normal completion. Uncertain probes leave the slot held.

The convergence registry uses the existing job notification verb. The production activity event keeps its scheduler-specific name.

## December 6 repair: report the two silent fallbacks

Echo (Small Failures) made this repair on the Chief of Staff's assignment of 6 December 2026, 20:10 PT. The no-silent-fallbacks ratchet counted two new catch blocks from this change, 495 against main's 493, and refused train B at its pre-push hook. Both are now handled or reported. The baseline is unchanged and no lines were moved.

- **Queued job start (`JobScheduler.processQueue`).** When the queued `triggerJob` throws, the scheduler still logs it and still puts a capacity wait back in the queue. It now also reports a degradation event: which job, why, and whether that run is delayed or dropped until its next scheduled time.
- **Dead pane process check (`deadPaneProcessGone` in `SessionManager.ts`).** The `process.kill(pid, 0)` probe moved into a small exported function. ESRCH means the process ended, so the job is completed. EPERM means it still exists under another user, so the slot stays held. Any other error is reported as a degradation event and the slot stays held for a later pass. Before this repair every non-ESRCH error kept the slot silently. That behaviour is kept, and now it is visible.

Over-block and under-block are unchanged: the same outcomes for each error code, plus a report. Rollback is a revert with no migration.

Evidence: on main cf2d54d7 with this change composed, the scanner's own rules count 493, matching main in every file. Mac Mini proof on patch 2271ddb7, test tree bbf2f03a: tsc clean, 291 of 291 repository rule tests, and 102 of 102 in the six focused files, including the new `tests/unit/dead-pane-process-gone.test.ts` and a new queued-trigger case in `tests/unit/job-capacity-episode.test.ts`.

**Second-pass review of the repair:** an independent reviewer subagent, with no stake in the repair, read it on 6 December 2026 and concurred: "The repair keeps the old behavior, adds real reporting, compiles as far as I can tell by reading, and the tests reach the new paths." It confirmed the outcome for every error code matches the old code, and that the baseline is untouched and no lines were moved. Two of its points were applied before commit: the scheduler test's report spy is now restored after each test, and the report's feature name matches the method, `SessionManager.reconcileDeadJobSlots`. Its third point is recorded here: an unusual probe error would be reported on every pass, but with a checked positive pid and signal 0, only ESRCH or EPERM is expected in practice.
