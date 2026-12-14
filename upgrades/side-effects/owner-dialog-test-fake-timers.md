# Side effects: the owner-dialog caller test runs on a fake clock

**Change class:** correction — corrects: observed: on 14 Dec 2026 the owner-dialog caller test file took 21.8 s on the M5 in #4707's first step, nearly all real waiting on the answer's 200 ms re-reads in ten cases (the slowest 6.5 s, 4.8 s, 3.2 s) — surface: the unit lane runs about 20 s shorter

## Change

Test-only. `tests/unit/session-manager-account-owner-dialog.test.ts` turns on fake timers after building the manager, and every call of the account-owner dialog answer goes through one helper that starts the answer, advances the fake clock by a fixed 60 s, then awaits the answer. Before, ten cases waited in real time on the answer's own 200 ms re-reads: about 21.8 s for the file on the M5 (Scaling, #4707's first step), the slowest cases 6.5 s, 4.8 s and 3.2 s. No product file changes.

## Why the bound cannot spin

The advance is a fixed amount (`advanceTimersByTimeAsync(60_000)`), never run-all-timers. Each answer's own polling is bounded far below it: at most 3 arrows x 8 re-reads on the first dialog, 30 re-reads waiting for the second, and 2 arrows x 8 re-reads on the second, each 200 ms: (3 x 8 + 30 + 2 x 8) x 200 ms = 14 s of fake time at most. Fake timers start after the manager is built, so no timer the manager sets up at construction is faked or advanced. The one case that already used fake timers (the readiness wait) is unchanged.

## What the assertions keep

Every assertion is unchanged: the same keys, the same reports, the same retry counts. Only how time passes changes.

## Side effects

- Over-block / under-block: none; no product behaviour changes.
- Level of abstraction: test harness only.
- Interactions: the fixed-wait ratchet counts fixed real waits in tests; this adds none (the advance is a fake-clock call, not a setTimeout or sleep).
- Rollback: revert the one test file.

## Test and awareness inventory

- Carried: every case in the file, assertions unchanged.
- Added: none. Removed: none.
- Awareness: none needed (test-only).

## Seen before

Searched: session-manager-account-owner-dialog | useFakeTimers | advanceTimersByTimeAsync | real-timer owner-dialog cases (tests, side-effects records, 2026-12-14)
Found: 2026-12-14 06:34 PT, Small Failures' spin hunt flagged this file (21.9 s); the Chief ruled it slow, not spinning, and approved this follow-up; Scaling measured it at 21.833 s on #4707.
Differs: the earlier owner-dialog changes added these cases on real timers; this only changes how their time passes.

## Conclusion

Removes about 20 s of real waiting from the unit lane; no product change.

## Second-pass review

**Reviewer:** Jobs, Projects and One Source of Truth (non-author, assigned by the Chief), 14 Dec 2026 08:34 PT: CONCUR on tree 2e0057eb; all 19 calls and assertions preserved, timers start after construction, the readiness case keeps its 20 s; the bound in this record corrected to 14 s on that read.
