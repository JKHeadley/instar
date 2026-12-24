# Side-Effects Review — A refused send that arrives says how it got in

**Version / slug:** `group-a-refused-send-that-arrives-says-how-it-got-in`

**Change class:** no-behaviour-change — tests only: one test file records what its own receiver saw and prints it when the test is red

## Three questions

1. **Harm removed, and how often:** on 24 December 2026 a2a-backup-routes was one of two red files that failed the first full try on a rented Linux pair (#5071). No further rented pair is ordered until both causes are known. The cause of the other one is repaired.
2. **Smallest change:** the receiver inside the test writes down its ports, each connection, each request and the moment it closed, and the test prints this when it is red.
3. **Left out on purpose:** a repair, because the cause is not known yet. The program is not touched, and no wait and no second attempt is added: either could hide what we want to see.

## What is known and what is inferred

- Known: the test closes the door of its own receiver and expects the message to go over the relay. It was reported as delivered locally, 23 ms after the start of the case.
- Known: the answer had the fields that only the receiver of this test sends, so the message did arrive there.
- Known: the bare sequence (close the door, then send) was refused every time in 6,000 tries on a Mac and 18,000 on Linux.
- Not known: how the message got in after the door was closed.

## What changes

- `tests/integration/threadline/a2a-backup-routes.test.ts`: a list `trail`, filled by the receiver, emptied before each case, printed with the first check of the refused case.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

None. All checks are the same.

## 3. Level-of-abstraction fit

In the one test that was red.

## 4. Signal vs authority compliance

No authority: test files only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

The added listener and the first handler only write a line; they answer nothing and delay nothing.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: A repair follows when a red has shown the cause; if no red comes, nothing more is built.

## 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

## Team posture
No person's content is involved.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the kept words of the failed rented try, the changes of this file since October, the local route of the send
- **Found:** #2142, which moved the receiver to a port never dialled before, against the same symptom from a kept connection
- **Differs:** that repair is in the file and the symptom came again. So another way in is likely, and this change makes it visible.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
