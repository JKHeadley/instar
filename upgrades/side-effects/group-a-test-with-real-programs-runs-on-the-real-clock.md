# Side-Effects Review — A test with real programs runs on the real clock

**Version / slug:** `group-a-test-with-real-programs-runs-on-the-real-clock`

**Change class:** no-behaviour-change — tests only

## Three questions

1. **Harm removed, and how often:** on 1 January 2027 one case of `tests/unit/browser-lane.test.ts` turned GitHub's test run of the main version red. The case starts two real programs, has one of them ended and has a real folder removed, but the test moves its clock by hand. Its helper gives up after about 500 steps of 10 milliseconds, and those steps pass in almost no real time. When the end of the program or the removal takes longer than that, the helper gives up. The run does not show which of the two it was.
2. **Smallest change:** one test file. That case runs on the real clock, with 25 seconds in all, 15 of them reserved for the clean-up.
3. **Left out on purpose:** the warm-up itself and the other cases are unchanged. Their programs are stand-ins, and their time limits, at most 2.6 seconds where they really wait, end before the steps do.

## What is known and what is inferred

- The case takes about 2 seconds longer, because the warm-up really waits that long before it ends a program that stayed behind.
- On the real clock a long stall can use up its time limits too. They are far longer than what the case needs.

## What changes

- **The case** that ends a program left behind by a closed browser switches to the real clock before it calls the warm-up, and calls it directly.
- **Its limits:** 25 seconds in all, 15 of them reserved for the clean-up. So the start has up to 10 seconds; before, it was 0.2 seconds of the clock that is moved by hand.
- **The comparisons** are the same as before: the answer of the warm-up, the program that is ended, and the other program that stays.

## 1. Over-block

None.

## 2. Under-block

None known. The case compares the same things, and it still fails when the program stays or when the wrong one is ended.

## 3. Level-of-abstraction fit

In the test file, in the one case that needs it.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None. The limits of 25 and 15 seconds are an invariant: they only end a case that hangs, and they lie inside the 30 seconds that the case already had. Measure: the warm-up waits 2 seconds before it ends a program, so the clean-up has more than seven times that.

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
simplestRobustRoute: The change rests on the standard Zero-Failure: a red test is repaired, also when it is rare. Required outcome: this case does not turn a run red only because real work takes longer than a clock moved by hand. Failure prevented: a red run of a change that has nothing to do with it. Guard: a trial in which the removal is slowed by one second on purpose; the old form fails in it and the new form passes.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the history of this test file and its earlier repairs
- **Nearest record:** the landed change that made another case of this file wait for the real removal of its folder
- **Found:** that case keeps the clock that is moved by hand, because its limit ends before the steps do
- **Differs:** here real programs have to end as well, and the limit was longer than the steps

## Constitution check

One run was completed on 1 January 2027, 02:18, with 113 standards checked. One remark:

- **Judgment Within Floors:** kept. The warm-up always divides its time into a start and a reserved clean-up, so the case has to name both. The start here makes one folder and starts two small programs, and 10 seconds are far more than that needs. A start that takes longer than that would fail the case. Nobody waits for these limits but the test.

After the run only the text about the evidence and this answer were added; the code did not change.

## Second-pass review

**Reviewer:** Reader: Codex Builder Two, a session that did not write this change. CODE PASS, 1 January 2027; the whole difference was read, no tests were run by the reader. The reader found that every comparison and the limit of 30 seconds stay, that no other case can run into the end of the steps, and that switching back to the real clock twice does no harm. How a start that takes too long is handled is still checked by the other cases. What exactly was slow in the red run stays open.
