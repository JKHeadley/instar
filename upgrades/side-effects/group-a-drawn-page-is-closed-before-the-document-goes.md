# Side-Effects Review — A page that a test drew is closed before the document goes

**Version / slug:** `group-a-drawn-page-is-closed-before-the-document-goes`

**Change class:** correction — corrects: observed: a full test run on 28 December 2026 was red with "document is not defined" although no test failed, and the same change was green a quarter of an hour later — surface: the test runs of the program

## Three questions

1. **Harm removed, and how often:** on 28 December 2026 a full test run was red with "document is not defined" although no test had failed. The same change was green when it ran again. Every such red costs one more full run.
2. **Smallest change:** one small helper ends such a test in the right order: it closes the page, lets what the page had begun have its turn, and only then takes the document away. Three test files use it, and a second page opened in the same test closes the first.
3. **Left out on purpose:** the pages themselves, and the other test files that draw pages: after a pause at the end of every case none of them drew anything late.

## What is known and what is inferred

- Known: 51 test files that draw pages were tried by hand, each with a pause of 1.6 seconds after every case. Two of them could not be run that way and one ended before its last case, so about these three nothing is said.
- Known: a new test file that takes the document away by itself can bring the same fault back. The helper says in its first lines why the order matters.

## What changes

- `tests/helpers/endPage.ts`: the end of a test that drew a page.
- `tests/unit/console-everyday-pages.test.ts`: uses it, closes the first page when a second one opens, and holds two new cases.
- `tests/unit/console-accounts-order.test.ts` and `tests/unit/console-accounts-antigravity-render.test.ts`: use it.

## 1. Over-block

None. No case is left out and no assertion is weaker.

## 2. Under-block

A page that starts something long after its end is still not waited for. Such a page is closed by then, and a closed page draws nothing.

## 3. Level-of-abstraction fit

In the tests, where the fault is. A page in a browser never loses its document while it runs.

## 4. Signal vs authority compliance

None is touched.

## 4b. Judgment-point check

None.

## 5. Interactions

The helper takes away everything that a test had put in the place of a global, as the three files did before by themselves.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: a full run is red only when a test fails. Ruled out: swallowing the error, which would hide a real one, and waiting a fixed time, which only makes the fault rarer. Guard: two cases, one for the page left open and one for the late answer.

## 7. Multi-machine posture
machine-local BY DESIGN: Tests only. No agent stores or shares anything.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** all test files that draw a page of the console, and earlier repairs of the same message
- **Found:** an earlier repair made some pages stop drawing after they were closed
- **Differs:** here the page was never closed, or its document was taken away while an answer was on its way

## Constitution check

One run on 28 December 2026 checked this text against every rule and had two remarks. First, one turn is no proof that everything has ended: true for a real browser. In these three files every answer comes from a stand-in that has it ready, so it arrives within that turn, and the page is closed before; a page that waits longer is named under what is missed. Second, a new test file could bring the old order back: named under Known. A rule for all test files would touch many that are good today; it comes when the fault is seen once more in another file.

## Second-pass review

**Reviewer:** Claude Builder Two (non-author) read both heads whole on 28 December 2026 before the seal. CODE PASS. One limit is named at the reader's word: the single turn covers an answer that is already there; a page that waits longer by itself is covered by being closed, not by the turn.
