# Side-Effects Review — The tests of repeated jobs no longer fail on the last day of the year

**Version / slug:** `group-retry-tests-start-on-a-fixed-day`

**Change class:** no-behaviour-change — tests only

## Three questions

1. **Harm removed, and how often:** on 31 December 2026 the full test run of the main version at GitHub was red only because of the date. The test winds its clock almost seven hours forward and uses a job that starts at midnight on 1 January. Every full run that begins in the last seven hours of the year fails this way, also at a second try.
2. **Smallest change:** one line in one test file: its clock starts on a fixed day in June.
3. **Left out on purpose:** the product. When the regular time of a job comes round, it gets fresh attempts. That is meant and stays.

## What is known and what is inferred

- The fixed day is good for every case in this file today. A new case that winds the clock forward by more than six months would reach 1 January again.
- Other tests use a job with the same start time. They are looked at separately and are not part of this change.

## What changes

- **The clock of the file** starts on 10 June 2026 at one in the morning, local time, in every case. One case sets its own day afterwards, as before.
- **The comment** at the yearly job says why it cannot start during the test.

## 1. Over-block

None.

## 2. Under-block

None known. No case is gone and no comparison is changed.

## 3. Level-of-abstraction fit

In the test file, at the one place where its clock is switched on.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None.

## 5. Interactions

None.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
unbounded-self-action: none. No restart, repeat, notice or message is added to the product.

## Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails without a fault in the product is repaired, not repeated. Required outcome: the test gives the same result on every day and at every hour. Failure prevented: a night in which no change can land. Guard: the day is fixed in the test and is not read from the computer.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** earlier repairs of tests that stop working on a certain date
- **Nearest record:** the landed change of 30 December 2026 that repaired such dates in January and February
- **Found:** that search moved the day and not the hour, so a test that fails only in the last hours of a day stayed hidden
- **Differs:** the same kind of fault, in a file that search could not show.

## Constitution check

One run on 31 December 2026, 10:03: 113 standards checked, no remark. After it one sentence under the known limits was made more exact.

## Second-pass review

**Reviewer:** Ladder Operations (non-author) read the whole test file in the commit itself. CODE PASS (31 December 2026), no finding.
