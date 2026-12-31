# Side-Effects Review — A page test closes every page it opened

**Version / slug:** `group-a-page-test-closes-every-page-it-opened`

**Change class:** no-behaviour-change — tests only, no product code

## Three questions

1. **Harm removed, and how often:** on 30 December 2026 at 17:41 a whole test run counted as failed although every case in it passed. A page of the dashboard that one test had left open still looked at its own address after the test had taken the address away.
2. **Smallest change:** the shared closing step for page tests takes every page a test opened, not only one. The test file of the conversations page names each page it opens and ends through that step.
3. **Left out on purpose:** the other page tests are not changed here. Which of them leave something running is measured next, over all of them; that is an open order with an owner and a day, 4 January 2027. The dashboard itself stays as it is.

## What is known and what is inferred

- Other page tests may leave a page open too. That is not measured yet.
- A page test that does not use the shared closing step can still make this mistake.

## What changes

- **The cause:** one case opens two pages one after the other. The closing step of the file closed only the last one. An open conversations page checks four times a second whether it is still the page in front, and for that it reads its address. After the test the address is gone, and the check ends the whole run with an error that belongs to no case.
- **The repair:** the file keeps a list of the pages a case opens and closes all of them. A closed page ends its check by itself, before it reads the address.
- **The shared step:** it already closed the page first, let late answers finish, and only then took the names away. It now takes more than one page.

## 1. Over-block

None.

## 2. Under-block

A new page test that opens two pages and closes one by hand is not stopped by this change.

## 3. Level-of-abstraction fit

In the shared closing step for page tests and in the one test file.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None.

## 5. Interactions

Three other test files use the shared step with one page. For them it does the same as before.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails without a fault in the product is repaired, not repeated. Required outcome: nothing of this test file runs on after its cases. Failure prevented: a whole run fails although every case passed. Guard: every page that a case opens goes into the list that the closing step works through.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** earlier errors that belong to no test case, and the earlier repairs of page tests
- **Nearest record:** the landed change of 28 December 2026 that brought the shared closing step, after a late answer had drawn a page that was gone
- **Found:** this test file did not use that step
- **Differs:** there an answer came late; here a page was never closed, so its timer went on.

## Constitution check

One run on 30 December 2026 on the text of this change: 113 standards checked, one remark. After it one sentence was added to the paper; no code was changed.
- No Deferrals, the look at the other page tests: right that the paper named no owner and no day for it. It is an open order with an owner and a day, 4 January 2027, and the paper now says so. It stays apart because this fault can turn every whole run red now.

## Second-pass review

**Reviewer:** Ladder Operations (non-author) read both files in the commit itself. CODE PASS (30 December 2026): both files are right.
