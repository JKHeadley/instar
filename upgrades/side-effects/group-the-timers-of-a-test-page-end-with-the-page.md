# Side-Effects Review — The timers of a test page end with the page

**Version / slug:** `group-the-timers-of-a-test-page-end-with-the-page`

**Change class:** no-behaviour-change — tests only, no product code

## Three questions

1. **Harm removed, and how often:** on 27 and 30 December 2026 a whole test run counted as failed although every case in it passed. A timer of a dashboard page went off after the test had taken the page away. For 27 December that is proven; for 30 December it is the only cause left, not reproduced.
2. **Smallest change:** one step in the setup file that every test loads: it notes the timers started while a page is in place and ends them once the page is gone. No page test is edited.
3. **Left out on purpose:** an answer that arrives after the page is gone is not a timer and is not covered here. The shared closing step for page tests, already there, is for that. Files that keep one built-in page until their very end are not covered either; none of them showed the fault.

## What is known and what is inferred

- **Nine page test files are not covered.** They ask for a built-in page with the line "@vitest-environment jsdom". That page stays until after the last closing step, so their timers are not ended here. The look after every file found no late read in them.
- The same holds for a page that a file takes away only after its last case. No file does that today.
- An answer on its way (a promise) is not a timer. The shared closing step for page tests waits for those.
- That the timers of a hand-moved test clock are never noted is read from the code. No case holds it.

## What changes

- **The cause:** a browser ends the timers of a page together with the page. The test program does not: it lets them run on. A test puts a page in place and takes it away at the end of the case. A timer the page had started then goes off without a page, and the error belongs to no case.
- **The repair:** the shared setup file notes every timer that starts while a page is in place. After a case it looks whether the page is gone. If so, it ends those timers, as a browser would.
- **What stays:** a page that stays for the next case keeps its timers. A timer started without a page is left alone. A page timer that throws while the page is still there fails the run as before.

## 1. Over-block

A timer that a test itself starts while a page is in place, and that should go off after the page is gone, is ended too. The page test files show no such case: all pass.

## 2. Under-block

A late answer, and the nine files that keep a built-in page to their end.

## 3. Level-of-abstraction fit

In the setup file that every test loads, because the mistake is possible in every page test and a rule in one file would have to be remembered in the next one.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None.

## 5. Interactions

Every test loads this file. The step only notes timers while a page is in place, so tests without a page run as before. The hand-moved test clock puts its own timers in place of the noted ones and is not touched.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails without a fault in the product is repaired, not repeated. It also follows Structure over Willpower: nobody has to remember to end the timers of a page. Required outcome: no timer of a page goes off after the page is gone. Failure prevented: a whole run fails although every case passed. Guard: tests/unit/test-setup-page-timers.test.ts, two of its five cases fail without the step.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** earlier errors that belong to no test case, and the earlier repairs of page tests
- **Nearest record:** the landed change of 30 December 2026 that closes every page a test of the conversations page opened
- **Found:** it repairs one file. Another file had failed the same way three days before
- **Differs:** this change ends the timers in one place for all page tests, so the next file cannot bring the fault back by forgetting.

## Constitution check

One run on 30 December 2026 on the text of this change: 113 standards checked, two remarks.
- Claims Carry Their Evidence and Its Limits: right. The comment in the code named both days as if both were proven. It now says that 30 December is known by exclusion only. No code line changed.
- Verify the State, Not Its Symbol, a page in place is taken as the owner of a timer: kept. It is true that a test's own timer is ended too when it starts beside a page and should go off after it. All page test files pass with the step, so none needs that today. A page that stays keeps its timers on purpose: ending them would break the next case.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author) read both files in the commit itself. CODE PASS (30 December 2026). Named by the reader as a limit: files with a built-in page are not covered.
