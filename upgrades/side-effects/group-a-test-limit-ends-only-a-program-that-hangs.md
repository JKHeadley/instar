# Side-Effects Review — A test's limit for its own program ends only a program that hangs

**Version / slug:** `group-a-test-limit-ends-only-a-program-that-hangs`

**Change class:** no-behaviour-change — tests only

## Three questions

1. **Harm removed, and how often:** on 1 January 2027 a full test run on a computer without free computing time failed in two test files the tested change does not touch. In `tests/unit/dangerous-command-guard-fail-closed.test.ts` a program that the test had started was ended at the test's limit of 30 seconds, and the test read that as a wrong answer. In `tests/unit/locked-proof-watch-end.test.ts` the test starts two programs one after the other and gave both together 2.5 seconds. Both limits had been made longer in December 2026, and both ran out again.
2. **Smallest change:** test files and one test helper. Where a test only waits for its own program to end, the limit is now four fifths of the test's own time and serves only to end a program that hangs. Where the tested program itself has a deadline that a slow computer can use up, the case begins again with new programs, at most three times.
3. **Left out on purpose:** the tested programs. The deadline of 5 seconds for tests stays in `scripts/locked-proof/watch-end-supervisor.py`. After the second step a very slow computer could still reach that deadline before the case ends the watch itself. That has not been seen and is not repaired here.

## What is known and what is inferred

- A command guard that really hangs is now reported after 96 seconds and no longer after 30 or 60.
- If three attempts in a row run out of time, the case still fails.
- A supervisor that got slower can pass at the second or third attempt. Every new attempt is therefore printed in the output of the test.

## What changes

- **The tests of the command guard** use one new limit, `hangLimitMs()`: four fifths of the time the test itself has. A stand-in program in one of them is now a link to a file that was started before, so macOS does not check it as a new program first.
- **The tests of the watch end** begin again with new workers only when the time between the first and the second step has really passed. Any other refusal still fails at once.
- **The other waits for a started program** in that file are longer too: for the workers, for the program that holds a lock, and for the questions to the system.
- **The case with a held lock** proves more than before. The lock is now held until the case ends, and the refusal must name it. Before, the case only looked whether any refusal came within 5 seconds.
- **Everything else** the cases compare is the same as before.

## 1. Over-block

None. A limit that runs out later stops less.

## 2. Under-block

A guard that takes between 30 and 96 seconds to answer no longer fails in these cases. The cases that hold the guard to its own time limit run the shipped text and did not change.

## 3. Level-of-abstraction fit

In the tests, because the wrong assumption stands there: that a computer starts a program within a fixed time.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None for the product. Two fixed limits in the tests. Four fifths of the test's time: the shared helper already uses this share, so that a wait ends before the test does and can say what was missing. Three attempts: each one begins with new programs and the longest time the tested program allows, and the printed line shows every repeat. Only one cause leads to a new attempt: the deadline had passed before the tested step was tried. Any other failure is red at the first attempt.

## 5. Interactions

None.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
unbounded-self-action: none. No restart, repeat, notice or message is added to the product. The repeat in the test ends after three attempts.

## Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a red test is repaired, also when it is rare. Required outcome: these files do not fail only because the computer is slow to start a program. Failure prevented: a red run of a change that has nothing to do with them. Guard: one new case lets the time run out on purpose at the first attempt; with one attempt only it fails with the message of the real run.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the history of both test files and the earlier repairs of tests that start programs
- **Nearest record:** two landed changes of 24 December 2026 that gave started programs more time
- **Found:** a longer fixed time ran out again on a fuller computer
- **Differs:** the limit no longer guesses how long a start takes; it ends only a program that hangs, and a used-up deadline leads to a new attempt

## Constitution check

One run was completed on 1 January 2027, 15:46, with 113 standards checked. Four remarks:

- **Verify the State, Not Its Symbol:** taken. A refusal within 12 seconds did not prove that the lock was the reason. The lock is now held until the case ends, and the refusal must name it. The time limit in this case is gone.
- **Zero-Failure:** taken in part. A new attempt now has only one cause: the deadline had passed before the tested step was tried. A failed start of the supervisor is red at the first attempt again. The remaining repeat is kept, because such an attempt has not tested the supervisor, and every repeat is printed.
- **Judgment Within Floors:** kept. A wait must end before the test does, otherwise nobody learns what was missing; the shared helper already uses four fifths for that. Three attempts are enough to tell a busy moment from a lasting fault, and the test's own time allows no long row of them.
- **No Unbounded Loops:** kept. Both loops are bounded. A new attempt first ends the old programs and then starts new ones, so it adds no load on top of the old one.

After the run the code of this one test file was changed twice: for the first two remarks, and because a passed deadline can be answered in two ways (the supervisor is still recovering, or it has recovered). The papers were changed to match, and one sentence of the plain text was made more exact.

## Second-pass review

**Reviewer:** Reader: Ladder Operations, a session that did not write this change. CODE PASS, 1 January 2027; the whole difference was read, with the supervisor script beside it. The reader looked hardest at whether a new attempt can hide a lasting fault, and found that it does not: a supervisor that gives up too early is still caught, because the clock must also be past the deadline, and a fault that is always there is red at the third attempt. The reader also named what stays open: if the deadline passes in the moment in which the second step is written down, the case can still end with "supervisor did not finish". That has not been seen. After that one condition was made more exact, because a passed deadline can be answered in two ways; the same reader read the change, and the PASS holds.
