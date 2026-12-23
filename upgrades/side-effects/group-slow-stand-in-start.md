# Side-Effects Review — Two tests wait long enough for their stand-in program to start

**Version / slug:** `group-slow-stand-in-start`

**Change class:** correction — corrects: observed: on 23 December 2026 at 13:36 Pacific a full check of an unrelated change ended red on three cases in tests/unit/fix-command-routing.test.ts and tests/unit/TopicResumeMap-framework-layout.test.ts, because a stand-in program written by the test did not answer within 2 seconds — surface: the time limits inside these two tests

## Three questions

1. **Harm removed, and how often:** on 23 December 2026 one full check of an unrelated change (21 minutes on the main test machine) ended red on three cases in two files. Both tests write a small stand-in program and start it at once; it did not answer within 2 seconds. One of the files also counts as related to nearly every server change, so its failure gets no second try. First red of both files in the log since 30 November; two of the three cases came in on the same day.
2. **Smallest change:** the limit in the first test goes from 2 to 10 seconds. The second test lifts the 2-second limit of the whole pass, which it does not examine, and gives a single lookup 3 seconds.
3. **Left out on purpose:** any change to the product and its limits; the other test files that write and start a program of their own (256 by a text search); and the question why such a start is slow on the test machine, which is being measured separately.

## What is known and what is inferred

- Known: with a stand-in that needs 3 seconds to answer, the old tests fail in the same three cases with the same messages as on the test machine.
- Inferred: that the start of the freshly written program was what took so long there. The log of the run does not record it.

## What changes

Only two test files change. The slow session still hangs for longer than the limit, and the stalled lookup still never answers, so both tests examine the same behaviour as before.

## 1. Over-block

None. Nothing is blocked.

## 2. Under-block

None. The product limits are the same. The case still fails if a session whose check timed out is ended, or if its mapping is lost.

## 3. Level-of-abstraction fit

The limits are in the tests, so they are changed there.

## 4. Signal vs authority compliance

No authority: test files only.

## 4b. Judgment-point check

No judgment: fixed limits in tests.

## 5. Interactions

The two slow cases take about 10 seconds each instead of 2, and the other case 3 seconds instead of less than 1. The files run next to others in the unit lane.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A good change is not refused because a machine was busy.

## Self-action
unbounded-self-action: no new loop, timer or retry in the product.

## Simplest robust route
simplestRobustRoute: this is it: the limits that were too short, in the two files that failed.

## 7. Multi-machine posture
machine-local BY DESIGN: the same test files on every machine that runs the lane.

## Team posture
No person's content is stored or shown.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the log of the test line since 30 November 2026 for both files, and the changes to them since then
- **Found:** a longer lookup limit for the same heartbeat in its integration test, for the same reason
- **Differs:** that one keeps the 2-second limit of the pass; here the start of the stand-in alone can use it up.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.
