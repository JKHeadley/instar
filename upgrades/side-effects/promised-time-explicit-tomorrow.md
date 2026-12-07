# Side-effects review: an explicit "tomorrow" reaches the end of the next local day

**Version / slug:** `promised-time-explicit-tomorrow`
**Date:** `2026-12-06`
**Author:** `echo (Orders Come Back session)`
**Second-pass reviewer:** `not required (no gate, sentinel, session lifecycle or messaging decision changes; the change widens one horizon inside a pure text reader)`
**Change class:** `Change class: correction — corrects: CMT-2833 — surface: a deadline written as "tomorrow" late in the next day, such as "by 11:59 PM tomorrow" said in the morning, is now recorded instead of ignored`

## Summary of the change

`resolveClock` in `src/monitoring/promisedUpdateDetector.ts` sets the horizon for a sentence containing "tomorrow" to the end of the next local calendar day (`zonedInstant(today + 2, 00:00) - now`) instead of the flat 36 hours. Both `detectPromisedUpdate` and `detectPromisedTime` share this reader, so both entry points gain the fix. Plain clock times keep `MAX_HORIZON_MS` (36 hours), and weekdays keep `MAX_WEEKDAY_HORIZON_MS` (7 days). Tier 1: one source line plus comments, and one test block. Effort: no spec round, one commit attempt.

## Decision-point inventory

- The horizon check inside the deadline reader: `invariant`. It is deterministic arithmetic on a parsed date, which only decides whether a sentence names a concrete deadline. The callers keep their own authority. The completion check only asks the session for a date and never writes one.

## 1. Over-block

The change lets more through, not less. Before, a legitimate "tomorrow" deadline more than 36 hours away was rejected. That was the defect.

## 2. Under-block

A sentence with "tomorrow" can now resolve up to about 49 hours ahead, at most to the end of tomorrow. It cannot reach further, because `dayOffset = 1` fixes the date. Anything stray in a "tomorrow" sentence still resolves to tomorrow's date. No issue identified.

## 3. Level-of-abstraction fit

The fix belongs in the shared reader, where the horizon is chosen. Fixing a single caller would leave the other one wrong.

## 4. Signal vs authority compliance

The reader is a signal producer with no blocking authority. Its callers stay as they are: the reminder sends a reminder, and the completion guard asks a question.

## 4b. Judgment-point check

No static heuristic is added at a competing-signals point. The change corrects arithmetic.

## 5. Interactions

- Promised-update reminders (PresenceProxy / late notices) can now arm for "tomorrow" deadlines past 36 hours. `tests/unit/late-notice-core.test.ts` reads this module and is in the focused run.
- Order capture on the Orders branch (#4325) calls `detectPromisedTime`. A morning hand-off with "by 11:59 PM tomorrow" will record an unconfirmed order there once both land.

## 6. External surfaces

More "tomorrow" deadlines are recognised, so a reminder or order can now exist where none did before. There is no new route, setting or message type.

## 7. Multi-machine posture

Machine-local by design and stateless. It is a pure function of text, clock and the configured time zone. Every machine runs the same code and gets the same answer for the same input. There is no state and nothing to replicate.

**Status surfaces:** none added or changed.

## 8. Rollback cost

Revert the commit. There is no state, migration or config. A reminder already armed from a "tomorrow" deadline simply fires once.

## Conclusion

A small, reversible correction with tests on both sides of every boundary it touches. Ship.

## Second-pass review (if required)

Not required. See the header.

## Evidence pointers

- `tests/unit/promised-update-detector.test.ts`, block "an explicit tomorrow reaches the end of the next local day".
- CMT-2833 (found while testing Orders Come Back, 2026-12-06).
