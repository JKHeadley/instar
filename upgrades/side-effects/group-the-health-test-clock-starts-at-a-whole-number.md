# Side-Effects Review — The clock of a health test starts at a whole number

**Version / slug:** `group-the-health-test-clock-starts-at-a-whole-number`

**Change class:** no-behaviour-change — tests only, no product code

## Three questions

1. **Harm removed, and how often:** on 30 December 2026 at 15:49 one case about the health page failed in a whole test run in which nothing was broken. It passed on its second try. An earlier repair of the same day had brought the fault in.
2. **Smallest change:** one number in one test: the clock that the case moves by hand starts at 1,000 instead of at the time the program has been running.
3. **Left out on purpose:** the health page itself stays as it is. No other test is changed.

## What is known and what is inferred

- The start value of the failed run was not recorded. That this rounding was the cause of that run is concluded from its message and from the proof below, not read from the run.

## What changes

- **A whole number:** the case stops its clock and moves it on by five seconds. The code starts its next round after at least five seconds. From a start with a fraction, the difference can come out as 4999.999999999999, and the round never starts. From a whole number it comes out as exactly 5,000.

## 1. Over-block

None.

## 2. Under-block

None known. The case still checks that the next round begins with the job that was skipped.

## 3. Level-of-abstraction fit

In the one test.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None.

## 5. Interactions

The other cases of this file use the real clock and do not change.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails without a fault in the product is repaired, not repeated. Required outcome: this case gives the same result at every start time. Failure prevented: a whole run needs a second try, or fails, because of a rounding in the test. Guard: the start is a fixed whole number, so the sum is exact every time.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every test that replaces this clock, and the earlier repairs of this file
- **Nearest record:** the landed change of 30 December 2026 that gave this case its own clock
- **Found:** it took the running time of the program as the start, a number with a fraction
- **Differs:** the other tests that move this clock by hand start at a whole number, or compare with the same sum.

## Constitution check

One run on 30 December 2026 on the text of this change: 113 standards checked, no remark.

## Second-pass review

**Reviewer:** Echo Bugs (non-author) read the one line in the commit itself and worked out the sum. CODE PASS (30 December 2026). Nothing else in the case needs the real clock: the limit of a read is a real timer, and the clock is given back after the case. The case can still go red: without resuming at the skipped job the next read is another job, and the comparison fails.
