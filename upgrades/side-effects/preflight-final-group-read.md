# Side-Effects Review — Final Process Group Read

**Version / slug:** preflight-final-group-read
**Date:** 2026-12-20
**Author:** Echo
**Change class:** correction — corrects: observed: the final cleanup check treats an unreadable process list as a surviving worker — surface: isolated verification can read the list once more within five seconds and still requires confirmed absence
**Second-pass reviewer:** Ladder Operations

## Summary of the change

After a test command finishes, the verifier checks for leftover workers. A failed attempt to read the process list can look like a worker that is still running. The verifier now tries once more if the final list is unreadable and time remains in the same five seconds. It proceeds only when a fresh list confirms that the group is empty.

## Decision-point inventory

The process list must parse and contain the verifier as group leader. The final observation distinguishes live, empty and unknown. Only unknown allows one more read with the remaining whole milliseconds. A late empty result fails. The timeout diagnostic takes precedence over the new unknown flag. The integration assertion reports both failure modes.

## 1. Over-block

An unreadable row anywhere in the listing can block the check. Persistent uncertainty and an exhausted budget must fail.

## 2. Under-block

No cached observation can clear the group. A live worker fails immediately. A successful second read still has to meet the original deadline.

## 3. Level-of-abstraction fit

The isolated process owner can inspect its own group. Queue scheduling and rerun eligibility are unchanged.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the diagnostic flag carries no authority. The caller still requires confirmed cleanup.

## 5. Interactions

The existing termination and kill loops keep their deadlines. Cleanup keeps the original leader check and signal targets. During final confirmation a visible worker fails the check even if other rows are malformed or the leader is missing. Only a complete listing with the leader can prove absence. Both focused checks and rule tests use the same failure description.

## 6. External surfaces

Only local process listings and cleanup diagnostics are affected. No process names or identifiers are added to reports.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each verifier checks its own group. Older machines continue to use their existing checks. No remote protocol, persisted schema or migration changes.

## Self-action

unbounded-self-action: none. The final check may run one extra process listing. Both reads share a monotonic deadline. There is no loop or new signal.

## Rollback cost

Revert the commit. No durable state or settings change.

## Seen before

- **Searched:** The history of orchestratorSeams.ts, the existing timeout diagnostics and the failing realExecPreflight case.
- **Found:** #4828 identifies a process listing stopped by its own timeout. In #4864 a normal child returned zero and the cleanup assertion failed. The record does not distinguish other read failures from survivors.
- **Differs:** A second observation can supply fresh proof only after an unknown result. An actual survivor remains a failure.

## Second-pass review

**Reviewer:** Ladder Operations. Requested on 20 December 2026. The pull request description carries the result.
