# Side effects: the origin config-reader test moves its two timed-out reads past the budget on a fake clock

**Change class:** correction — corrects: observed: on 14 Dec 2026 Scaling's inventory put tests/unit/telegram-origin/config-reader.test.ts at 10.2 s; two reads that are meant to time out (held by a blocked stat) each sat out the 5 s read budget in real time — surface: the unit lane runs about 10 s shorter

## Change

Test-only. The file turns on fake timers that still follow the real clock (shouldAdvanceTime) and turns them off after each test. One helper, `timesOut(pending)`, attaches the timeout expectation, installs the stat mock's signal, starts the read, waits for that signal that the blocked stat has started (no fake time passes while it waits, so the running source poller gets no extra turn), checks exactly one stat started, then advances the fake clock by the read budget (5 s). The two timed-out reads use it. The reads that must succeed are untouched: because the clock still follows real time, they keep the real 5 s budget the comment above it asks for (2 s was too short on a loaded host). No product file changes.

## Why it cannot hang or weaken a check

The reader arms its timeout synchronously when the read starts, and its deadline uses Date.now(), which the fake clock moves together with the timer. The advance happens only after the blocked stat has started, so the read is past the point the test means to block. If the advance were ever missed, real time still ends the budget as before; it cannot hang. Every assertion is unchanged: the timeout errors, the single blocked stat, no late worker, one fresh byte read, the kept revision and the revoke on a real refusal.

## Side effects

- Over-block / under-block: none; no product behaviour changes.
- Level of abstraction: test harness only.
- Interactions: the fixed-wait ratchet counts fixed real waits; this adds none.
- Rollback: revert the one test file.

## Seen before

Searched: config-reader.test | OriginConfigReader | origin-config-reader-timeout | BUDGET_MS | useFakeTimers (tests, side-effects records, 2026-12-14)
Found: 2026-11-07..18, the budget was raised from 2 s to 5 s because reads that must succeed ran out under a full parallel run (the comment in the file).
Differs: this keeps that 5 s real budget for the reads that must succeed and only skips the wait on the reads built to time out.

## Test and awareness inventory

- Carried: every case in the file, assertions unchanged. Added: none. Removed: none.
- Awareness: none needed (test-only).

## Conclusion

Removes about 10 s of real waiting from the unit lane; no product change.

## Second-pass review

**Reviewer:** Jobs, Projects and One Source of Truth (non-author, the Chief's split), 14 Dec 2026 08:49 PT: CONCUR on tree 5705a454; the mock signal is armed before the synchronous first stat and the helper keeps the original promise identity for the retry check. Two earlier HOLDs on this read were fixed first: the wait no longer passes fake time while the poller runs, and the signal is installed before read() starts.
