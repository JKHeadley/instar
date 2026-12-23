Main's own check needed a second try for telegram-reply-port-resolution twice in 24 hours (23 December, 01:54 and 03:35 PT). The line then refuses that check as a baseline, and each landing needs its own check of about 50 minutes. The landing-gate guard test failed main's check on 20 December and needed a second try on 23 December.
Each file gives its script more time through the existing shared helper, and the guard test names its limit when it is reached.
Left out: any product change, a new helper or setting, and the other tests with a fixed limit.

# Two script tests wait longer on a busy computer

**Change class:** correction — corrects: observed: on 2026-12-20 and 2026-12-23 two script tests failed in three checks of main on a busy Studio; one ended its script at its own time limit, the other got no exit code, from which its limit is inferred — surface: two test files under tests/unit

## Summary of the change

Tier 1, tests only:

- **telegram-reply-port-resolution.test.ts.** The limit for the reply script goes from a fixed 10 s to `waitDeadlineMs(20_000)`, which is up to 60 s for one script in the full run. The test's own limit of 120 s still stands above it.
- **dangerous-command-guard-gh-pr-merge-gate.test.ts.** The limit for one guard run goes from 15 s to 60 s (`waitDeadlineMs(20_000, CASE_MS)`). One case runs the guard four times, so a case may last 300 s instead of 90 s. A guard that is ended at the limit now fails with ETIMEDOUT instead of a missing exit code.

## Decision-point inventory

None in the product.

## 1. Over-block

None. No check became stricter.

## 1b. Simplest robust route

The shared helper `waitDeadlineMs` exists for this. Its setting, INSTAR_TEST_LOAD_SCALE, would stretch the waits of every test that uses the helper, and the first file did not use it.

## 2. Under-block

- A script that hangs still fails its test, after up to 60 s instead of 10 or 15.
- The case with invalid ports runs nine scripts in turn under one 120 s limit. If they are slow together, that limit ends the case. This is as before, and it has not been seen.
- A script that became slow but stays under 60 s no longer fails here. Neither file tests speed. The guard's own time budget is tested in dangerous-command-guard-fail-closed.test.ts, which is unchanged.

## 3. Level-of-abstraction fit

The numbers stand in the two tests that failed.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md nothing changes.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

- On a quiet computer nothing takes longer: the limit only ends a script that has not finished.
- The push config allows a test 10 s in all. There the runner's own limit ends a slow case of the first file, as before.
- No spec promises either limit. The spec that names the first file, telegram-delivery-robustness.md, lists its cases and gives no time.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

Not applicable: test code only.

## 7. Multi-machine posture

Test code runs on whichever machine tests the change. No state is kept.

## 8. Rollback cost

Revert the commit. No data is involved. Either file can go back alone.

## Self-action

None.

## Seen before

- **Searched:** both file names in the test log since 2026-11-29, the history of both files, and docs/specs for the limits
- **Found:** the first file failed twice on 2026-12-23. The guard file failed on 2026-12-20 at a limit of 5 s; #4862 raised that to 15 s the same day; it failed again on 2026-12-23
- **Differs:** the first file never had a repair. For the guard this is the second raise, so it also prints its reason. ETIMEDOUT at 60 s would prove that the limit was reached, not why. Then the script is looked at before the limit is raised a third time

## Evidence pointers

- First file: both failures read "script hung", the text the test writes only when its own 10 s timer ends the script. That is proven.
- Guard file: both failures had no exit code, in two different cases. That its own limit ended it is inferred, because the test threw the reason away. The new line keeps it. When a guard run cannot start or is ended, the case then shows that error and not the guard's own output.
- How long either script would have needed is not known. All of them passed alone right after.

## Constitutional review

Checked on the final draft, 23 December 03:37 PT, against 111 rules: no points.

## Class-Closure Declaration

unbounded-self-action: n/a. All waits have an end.

## Second-pass review

**Reviewer:** Operations

Verdict: PASS on the code, with corrections of wording that are made.

"No new false pass found. Telegram rejects on timeout. Every guard case requires numeric 0 or 2 and none expects a spawn error. Throwing res.error preserves normal assertions but skips their stderr diagnostics on spawn failure."

Operations asked that the record say that only the first file's timer is proven, that ETIMEDOUT would not explain why the limit was reached, and that the minute per script stands under the limit of the whole test. The record now says so. Operations read the source only and ran no tests.
