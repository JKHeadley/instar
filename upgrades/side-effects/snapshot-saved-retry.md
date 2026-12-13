# Side-Effects Review — the unit retry also covers the snapshot-saved worker timeout

**Version / slug:** `snapshot-saved-retry`

**Change class:** correction — corrects: observed: Studio main 6c03b98f (12 Dec 2026 13:14 UTC) went red because the unit lane exited 1 with zero failed tests and the single error '[vitest-worker]: Timeout calling "snapshotSaved"', which the existing worker-timeout retry did not recognize — surface: readTaskUpdateTimeouts in src/localVerify/unhandledErrorsReporter.ts

## Summary of the change
- `src/localVerify/unhandledErrorsReporter.ts`: `readTaskUpdateTimeouts` accepts a complete error list made only of the two worker RPC timeouts in the new `WORKER_RPC_TIMEOUT_MESSAGES` set, "onTaskUpdate" (as before) and "snapshotSaved" (new). Everything else about the existing retry is unchanged: one whole-lane retry inside the original unit deadline, only when the report is complete with zero failed tests, accepted only when the retry is clean and comparable.
- `tests/unit/localVerify/orchestrator.test.ts`: one case retries and passes on snapshotSaved alone and mixed with onTaskUpdate. Two cases join the refusal table: snapshotSaved mixed with another error, and a different worker timeout (onCollected).

Harm prevented: a main check red for about 48 minutes, holding every merge, when no test failed.

## Replaces
Pull request #3929 (opened 26 Nov, 6457 commits behind main). It conflicts in all three of its files, and main has since gained the task-update retry it duplicated. This car carries the same rule through that existing path instead. #3929 is closed with a link once this lands.

## Decision points
- **Why the existing path:** the retry, its acceptance rule and its receipts already exist and are tested. Adding a message to the set is the smallest change.
- **Real failures:** a failed assertion, an incomplete report, any other error text, or a repeat of the fault on the retry still fails the check (all covered by the existing tests).

## Self-action
unbounded-self-action: closed. At most one retry per verify, inside the original unit deadline (unchanged).

## Signal vs authority
No change. A retry can only pass by running clean.

## Multi-machine posture
The same on every verify machine.

## Rollback cost
Revert the commit. No state change.

## Seen before

Searched: snapshotSaved | readTaskUpdateTimeouts | Timeout calling (open PRs, src/localVerify, this week's red main checks, the eight-reds read)
Found: open PR #3929 (26 Nov, same message, its own retry path) and the onTaskUpdate retry already on main (readTaskUpdateTimeouts, unit-task-update-retry)
Differs: #3929 built a separate retry and is far behind main. This adds the message to the retry main already has.

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line), an independent session that wrote none of this, 12 Dec 2026. Round 1, 12:29 PT: HOLD. The retry reuses the first checkout, and with CI removed from the lane env the pinned Vitest may write a missing snapshot on the first attempt that the retry then consumes. Answer: an exact-source read of vitest 2.1.9 (resolveConfig: mode 'new' when not CI) and @vitest/snapshot (in 'new' mode a missing snapshot is written and passes on that same attempt). So the retry reaches only the verdict the first attempt already had. The tree tracks no snapshot files and no snapshot matchers. 12:29 PT, the same round: CONCUR on exact tree 8772cafc.

> Pinned Vitest source confirms new snapshots already pass on their first assertion in new mode. I also verified no tracked test snapshot files or standard matcher uses on exact tree. Hold cleared: CONCUR 8772cafc for one complete clean lane retry after this RPC-only error. Track disabling automatic snapshot creation as its own verifier correction. Runtime screen remains owed.

Follow-up taken: disabling automatic snapshot creation in the verify lanes is its own verifier correction on the Small Failures list.
