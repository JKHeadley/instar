# Scheduled reviews due together

**Change class:** correction — corrects: observed: when two jobs were due together a catalog reload in the first callback cancelled the second before it could record a start or skip — surface: scheduler timer registration during live reload

This group contains only the scheduler correction described in keep-due-timers.md.

unbounded-self-action: none

## Decision points

A timer survives only when the active machine still owns a matching enabled schedule for that job identifier. The weak map holds the original schedule because Croner expands aliases. Removed and disabled timers stop. The scheduler still resolves the latest job definition before admission.

## Effects and limits

The clock supplies a signal. Claims, role checks, limits, retries and gates retain authority. More jobs can now reach the ordinary queue together. A timer change replaces the old clock and does not replay old work. Stopping the scheduler still cancels every timer. No persisted data, external calls, new model calls, user interface or permissions change. Reverting restores full timer replacement and the risk of losing a simultaneous firing.

## Second-pass review

**Reviewer:** timer_review, independent Codex reviewer. The first review caught normalized aliases. The reviewer approved storing the original string and testing hourly aliases and route changes. The test now uses a local hour boundary.

## Seen before

Searched: I checked the latest 1,000 commit subjects through aa22e308 for scheduler or timer reloads and reviewed the December 20 reproduction.
Found: On 2026-12-20 a reload during the first callback cancelled the second review due in the same minute.
Differs: The scheduler keeps each unchanged timer so that an already due callback can run once.
