# Side-Effects Review — Group: Final Process Group Read

**Version / slug:** group-preflight-final-group-read

**Change class:** correction — corrects: observed: the final cleanup check treats an unreadable process list as a surviving worker — surface: isolated verification can read the list once more within five seconds and still requires confirmed absence

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Isolated cleanup, diagnostics and tests | preflight-final-group-read.md | Unit controls, built verifier integration and verification lifecycle |

## Decision points

The sole correction preserves every assertion and the existing time budget.

## Signal vs authority

An unknown result still prevents the next lane from starting.

## Multi-machine posture

Each verifier uses its own process list.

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
