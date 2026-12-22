# Side-Effects Review — Group: Scheduled job exit status

**Version / slug:** `group-scheduled-job-exit-status`

**Change class:** correction — corrects: observed: seven scheduled runs showed success after their processes exited with status 1 — surface: the ordinary monitor records a known nonzero job exit as failure just as the backup check does

## Summary of the change

Harm. Seven scheduled runs reported success after their processes exited with status 1 during connection failures.
Smallest change. Let the ordinary monitor use the job exit status it already has so the scheduler records failure through its existing path.
Left out. No text matching, retry changes, historical edits or changes to interactive sessions.

## Composition

One correction in SessionManager and its real terminal test. The plain overview is in upgrades/side-effects/scheduled-job-exit-status.eli16.md and the release note in upgrades/next/scheduled-job-exit-status.md.

## Decision-point inventory

SessionManager.completeExitedSession already knows whether the process stopped mid-work. Use that result for jobs even when the regular monitor gets there first. JobScheduler.notifyJobComplete reads the saved status before recording the outcome.

## 1. Over-block

No work is blocked. A job that does useful work before exiting nonzero still counts as failed. A declared skip cannot override a failed session. A recovered connection followed by exit zero keeps its existing outcome.

## 2. Under-block

There is no new inference for a missing status, signal alone or a process that exits zero without doing the work. An unknown retained exit on the backup path still fails.

## 3. Level-of-abstraction fit

The session manager owns the exit observation. Changing the scheduler alone would leave the session and job histories in disagreement.

## 4. Signal and authority

Under docs/signal-vs-authority.md this is a deterministic result from an observed operating system exit code. No terminal text controls a decision.

## 4b. Judgment-point check

Neither user intent nor the cause of the failure needs to be inferred. A connection error that recovered cannot trigger this change on its own.

## 5. Interactions

The existing running-session check, rate-limit reason, operator kill handling, completion event and pane cleanup stay in place. Existing failure counters, alerts and retry policies can now see these failures. No second notification or retry mechanism is added.

## 6. External surfaces

Job history can now show failure where it used to show success. No command, setting, schema or screen changes.

## 7. Multi-machine posture

Machine-local. Each host classifies its own job exits after installation. No shared state needs migration.

## 8. Rollback cost

Revert this change and install normally. Earlier results remain as recorded.

## Conclusion

Tier 1. The fix reuses the existing failure reason and status. It makes no claim that interrupted work had no effects.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. This change adds no loop or new action.

## Evidence pointers

The seven observed runs comprise one storage check, three planning runs and three feedback runs. Each recorded success alongside exit status 1. tests/unit/dead-job-pane-cleanup.test.ts covers both monitor modes, both exit codes, retained job cleanup and an interactive control.

## Seen before

- **Searched:** SessionManager terminal exit handling and JobScheduler completion on the package base.
- **Found:** The backup sweep already records a nonzero job exit as failed. The regular monitor test explicitly expected completion on exit 3.
- **Differs:** Both paths now honor a known job failure, regardless of which path first observes the exit.

## Second-pass review

**Reviewer:** Independent session lifecycle reviewer (exit_review)

Concur with the review. Under Rule 116, the simplest robust route is to use the observed exit status in the existing completion path. Both monitors now record known nonzero job exits as failures. The scheduler already reads that result. The test covers zero, nonzero, and interactive sessions in both monitor modes. I reviewed the code and tests without running them.

The same reviewer checked the final test corrections and concurred under Rules 70 and 116. The existing rate-limit cases cover exits zero and one without a false alert. A failed job with a live split pane keeps that pane. The exit-three case checks the failure reason and the interactive control.
