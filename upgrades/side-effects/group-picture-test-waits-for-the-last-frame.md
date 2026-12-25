# Side-Effects Review — The picture test lets the last frame of the page run before it cleans up

**Version / slug:** `group-picture-test-waits-for-the-last-frame`

**Change class:** no-behaviour-change — one test file, no product code

## Three questions

1. **Harm removed, and how often:** a hosted unit run on main failed on 24 December 2026, 21:24 PT, although every test file in it passed (1,639 files). It reported two errors outside of any test, `window.matchMedia is not a function`, both out of `doc-page-pictures.test.ts`. A red run of this kind has to be read by somebody before main can be trusted.
2. **Smallest change:** the cleanup of this test waits for one animation frame before it removes its stand-ins. Five lines in one test file.
3. **Left out on purpose:** `doc-page-app-selection.test.ts` cleans up in the same way; it was not seen failing and stays as it is. The page itself stays as it is, because in a real browser `matchMedia` does not go away. No general rule for all tests.

## What is known and what is inferred

- Known: hosted run 51731540399, unit shard 4 of 4, two unhandled errors; the stack goes from an animation frame to `positionThreads` in `dashboard/docs/doc-page.js` and from there to `isWide`, which asks `matchMedia`.
- Known: the page asks for that frame as the last step of its rendering, and the test removed the stand-in for `matchMedia` in its cleanup without waiting.
- Known: frames run in the order in which they were asked for, so the one of the page runs before the one of the cleanup.
- Known: the test came to main on 24 December 2026 with the pictures in documents.
- Known: the failure was called up on purpose, in trial copies that are not part of this change. With the stand-ins removed first and one frame awaited afterwards, both cases passed and the run ended red, as in the hosted run. A second copy counted the errors of the page: one with the stand-ins removed first, none with the frame first.
- Not shown: the wording of the error in the trial copies, because the reports shorten it. The wording is known from the hosted run.

## What changes

- `tests/unit/doc-page-pictures.test.ts`: the cleanup waits for one animation frame, and only afterwards removes the stand-ins.
- Both cases stay word for word.

## 1. Over-block

None. Nothing is blocked.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

In the cleanup of the test that sets the stand-ins, because that is where they were taken away too early.

## 4. Signal vs authority compliance

No authority: a test only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

None. The wait is one frame of the simulated browser, about 16 ms for each of the two cases.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: the file cannot make a run red when its cases pass. Making the page tolerate a missing `matchMedia` was left out, because every browser has it. Ignoring errors outside of tests was left out, because they show real faults. Failure prevented: a red unit run with every case passed. Guard: the test runner goes on reporting every error outside of a test.

## 7. Multi-machine posture
machine-local BY DESIGN: A test only. It runs inside one process on the machine that runs the tests, and its simulated page ends with it, so there is nothing to share.

## Team posture
Who may see or act stays as it is: only a test file changes, no list, page or right is touched.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the three open pull requests, the history of the test and of the page on main, and the tests that load this page
- **Found:** one more test with the same cleanup, not seen failing
- **Differs:** nothing is replaced; one cleanup waits a moment longer.

## Constitution check

25 December 2026, 01:45 PT: one run on this text, completed, 112 standards, one point: the paper said that the failure had not been reproduced (rule about evidence for a repair). Answer: it was then reproduced on purpose, 01:50 and 01:51 PT, and the paper says how, in its list of what is known. After the run only that line, this paragraph and the numbers of the test runs were changed.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-25.
