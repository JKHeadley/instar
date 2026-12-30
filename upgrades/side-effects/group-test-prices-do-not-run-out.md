# Side-Effects Review — The prices in the go-live tests do not run out

**Version / slug:** `group-test-prices-do-not-run-out`

**Change class:** no-behaviour-change — tests only, no product code

## Three questions

1. **Harm removed, and how often:** since 30 December 2026, 00:00 UTC, every full test run fails at one case, whatever the change. The case uses prices with the fixed date 15 November 2026, and the program counts a price as fresh for 45 days.
2. **Smallest change:** the helper of these tests dates its prices from the day before instead of a fixed day. No case less, no check weaker, and the 45 days of the program are not touched.
3. **Left out on purpose:** the program itself, which judged the old price rightly, and other tests with a fixed date. A search for those follows.

## What is known and what is inferred

- Other tests may carry a date that runs out later. They are looked for with a clock that is set forward. That work is ordered and has a date.

## What changes

- `tests/integration/geminiPaygGoLiveHarness.ts`: `seedManifest` reckons the date from the clock of the test: the day before, 00:00 UTC, because the price list wants a day boundary. Without a clock it takes the time of the computer.
- `tests/e2e/gemini-payg-go-live-alive.test.ts`: it runs on a clock of its own, 20 November 2026, and hands it to the helper. A price dated later than that clock would not be valid yet.

## 1. Over-block

None. A price that is too old is still refused, and that is tested elsewhere with its own dates.

## 2. Under-block

A case that sets its clock forward by more than 43 days would be refused, as it should.

## 3. Level-of-abstraction fit

In the one helper that both test files share.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None.

## 5. Interactions

Two test files use the helper, one integration and one end-to-end. Both need a fresh price.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: these cases fail only when the program is wrong. A later fixed date is out: it would run out again. Failure prevented: a stopped test line. Guard: the date follows the clock.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every use of this helper and every fixed price date in the tests
- **Found:** one other test file has prices of 20 November 2026. It gives the program a fixed clock too, so its prices stay fresh
- **Differs:** this change repairs the date that has run out.

## Constitution check

The check completed twice on 29 December 2026.
At 16:13 it read the first form, which still dated every price from the time of the computer, and made two remarks. (1) No governing standard was named. ANSWER: it is the Zero-Failure Standard: the test suite is green at all times, and whoever sees a failure repairs it. (2) Another test with a fixed date was only named for later. ANSWER: it was looked at. It gives the program a fixed clock together with its prices, so it cannot run out, and the text says so.
At 16:14 it read the final form and made one remark: the text shows no test run after the repair. ANSWER: the section on the proof names both. The failure is the full run of 30 December 2026, 00:10 UTC. The two files run with the change on a Mac and on Linux, and the change is admitted only when both are green.

## Second-pass review

**Reviewer:** Claude Builder One (non-author) read the change on 29 December 2026. First NO: the second test file runs on its own clock, and there a price dated yesterday would not be valid yet. After the repair PASS, on exactly the two places the reader had named. The reader ran the real price code with the dates of both files: today, 20 November, 1 December after the file's own jump, and a case that runs across midnight are all accepted. No assertion changed, no case less.
