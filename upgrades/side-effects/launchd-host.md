# Identify deferred launches in a macOS login session

**Change class:** correction — corrects: observed: macOS deferred both real launch tests while the login session allowed only on-demand starts — surface: local verification diagnostics and two macOS integration tests

## Decision-point inventory

After the existing process ID wait and confirmed job removal, the launcher reads the requested GUI domain header. Only one positive on-demand count yields the distinct host-unavailable error. The two real launch tests warn and skip only for that error.

## 1. Over-block

Missing, unreadable, nested, zero or ambiguous counts leave the ordinary failure in place. The deadline stays unchanged.

## 2. Under-block

A concurrent process ID regression could be masked while that host state is present. Each skip names the condition. A failed bootstrap or unconfirmed job removal never qualifies. Successful launches still exercise all assertions.

## 3. Level-of-abstraction fit

The launcher classifies the host observation. Only the integration tests decide to skip.

## 4. Signal vs authority compliance

No host setting changes. The service still refuses fallback when the first job may remain live. The independent review covers both new runtime skips.

## 5. Interactions

The existing plain-spawn fallback receives a clearer reason. A trial caller still receives an error. The domain dump stays in memory and is never logged.

## 6. External surfaces

The error names on-demand-only mode. There is no new API or operator action.

## 7. Multi-machine posture

The count is read on the affected machine. The existing CI and non-macOS exclusions remain. Simulated launches cover the branch on the Mini. A skipped live case provides no proof of a working launch.

## 8. Rollback cost

Revert the correction to restore the generic failure. No migration is needed.

## Seen before

- **Searched:** Both Studio attempts, retained failure details, the macOS launch log and the current GUI header.
- **Found:** On 2026-12-15 pull request 4731 encountered pending launches on both attempts. A temporary Interactive job also registered with zero starts, and its removal was confirmed.
- **Differs:** The helper distinguishes this host condition after cleanup while preserving the ordinary failure elsewhere.

## Self-action

The existing poll and stop rules stand. A missing process ID adds one read of the GUI domain after confirmed cleanup.

## Second-pass review

**Reviewer:** Small Failures and Big Delays, non-author, concurred on the implementation, both runtime skips and the unchanged fallback rules. The reviewer checked the live Studio header and the negative cases.
