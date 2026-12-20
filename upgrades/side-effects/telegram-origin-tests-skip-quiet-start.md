# Side-Effects Review — tests of the Telegram sender skip its quiet start

**Version / slug:** `telegram-origin-tests-skip-quiet-start`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: every test that opens the Telegram sender sits through its 1.25 second quiet start, although only the restart of a sender needs it — surface: a test option shortens that start; the server never passes it and keeps the full pause
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one optional test setting in two source files, undone by a revert.

A new Telegram sender waits 1.25 s before it sends, so that it cannot overlap permits its predecessor gave out. Most tests open a fresh sender with no predecessor, and each one waited the pause out.

The new option `capacityQuietMs` sets the pause. The start-up code of the server does not pass it, so production keeps 1.25 s. Ten test files and two helpers set it to 0.

**Evidence:** The real runtime was opened six times by hand on the Studio, in turns with and without the pause. With it an opening took 2.3, 1.9 and 1.8 s; without it 0.6, 0.3 and 0.9 s. The first permit was given each time. The eight unit tests of the permit class, one of them new, passed by hand with a stand-in for the test runner.

**Not run yet:** the test files with this change, apart from the permit class's own unit tests. **Not measured:** the time saved in a full run.

## Decision-point inventory

- **When a new sender may give its first permit** — invariant; basis: enumerable-domain; evidence: a permit lives 250 ms and counts for one more second, so 1,250 ms covers every permit of a predecessor. The default is unchanged.

## 1. Over-block

None.

## 2. Under-block

**A short pause in production** would let two senders exceed the rate limit together. Only the runtime's caller can set it, and the server's start-up code does not. One restart test keeps the real pause and checks that it lasted. A unit test checks the default to the millisecond.

## 3. Level-of-abstraction fit

The pause is applied in two places, the permit class and the runtime's opening. Both read the same option, so they cannot differ.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- **The rate limit of ten sends per window** is untouched, also when the pause is 0. The unit test checks that.
- **Tests that start the real server path** keep the full pause.
- **A runtime reopened from another's options** inherits the setting, except in the restart test that checks the pause.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design, as before: each machine's sender owns its own permits.

## Self-action

unbounded-self-action: none; no new controller, loop or timer.

## 8. Rollback cost

Revert the commit. No setting or stored data changes.

## Seen before

- **Searched:** the history of TelegramOriginRuntime.ts and OriginEgressCapacity.ts, and every test that opens the runtime
- **Found:** 2026-09-08 #2010 (the pause was added), 2026-11-21 #3622 and 2026-12-12 #4648 (later changes to the same class, which left the pause as it is)
- **Differs:** none of them let a test shorten the pause

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
