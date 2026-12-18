# Side-Effects Review — Group Mini trial snapshot

**Version / slug:** group-mini-trial-snapshot
**Date:** 2026-12-18
**Author:** Echo (Scaling the Test Line)
**Change class:** capability — ladder: not applicable: bounded process sampling inside the existing opt-in small peer trial adds no new activation path

## What this composition holds

| Member | Record | Screen |
| --- | --- | --- |
| Retry an incomplete worker snapshot | upgrades/side-effects/mini-trial-snapshot.md | Seven deterministic cases and 130 live read-only samples passed on the Mini for the reviewed helper. |

## Decision points

The native helper discards an inconsistent pass and reads both counters and the process table again. At most three passes can run. Retries must start within 250 milliseconds. A persistent gap fails measurement. Other errors propagate immediately.

## Self-action

unbounded-self-action: none

The existing 1,800 millisecond invocation limit and two-second watchdog deadline remain in force. Signal delivery still enumerates once and checks process generations.

## Signal vs authority

The helper supplies complete observations. The watchdog still stops a trial on low memory, pressure, stale samples or measurement failure. The change grants no admission authority.

## Multi-machine posture

The Mini already has the reviewed helper. Compare the Python file directly on installation. Neither the local copy nor publication lifts the full-run drain. No other machine needs a configuration change.

## Rollback cost

Restore the previous helper in an idle window and revert the published change. There is no state migration.

## Seen before

- **Searched:** The small peer trial spec, watchdog, execution scope and both Mini attempts for #4751.
- **Found:** The first attempt crossed the memory floor. The second failed to measure a complete process snapshot. Its cause remains uncertain.
- **Differs:** Only an inconsistent snapshot can trigger another measurement within the same invocation. The memory floor is unchanged.

## Second-pass review

**Reviewer:** Increasing Throughput (non-author), 18 Dec 2026. CONCUR 88f7ef6e covered the runtime and tests in c10dc4ef. The reviewer checked independent snapshots, the retry cutoff, error propagation, signal delivery and the outer deadlines. The final grouped tree still awaits its focused screen.
