# Side-Effects Review — A late answer stays late in the test of the session start

**Version / slug:** `group-a-late-answer-stays-late`

**Change class:** no-behaviour-change — tests only, no product code

## Three questions

1. **Harm removed, and how often:** on 30 December 2026 the same test file turned a check of the main version red at 02:43 and two whole test runs at 12:49 and 13:27, although nothing was wrong with the changes. Each time it passed when it ran alone.
2. **Smallest change:** one test file. Its server used to answer after five seconds, against a script that gives up after four. Now it answers a late question only when no script of the test is running any more. The two long cases get a time limit that ends only a real hang.
3. **Left out on purpose:** the start scripts themselves stay as they are. A longer delay is left out: it would only make the race rarer and the test slower.

## What is known and what is inferred

- Why the late answer got in is possible, not proven: the computer probably stood still for a moment, and the script then found the answer before it looked at its clock. That an answer did come is certain: only then does the script leave out the line that was missing.
- The first question of each case still has to be answered within the four seconds of the script. A computer that stands still for longer than that can still turn this file red. Nobody has seen that yet.
- Why the starts were slow on that day is not measured.

## What changes

- **A late answer is late every time:** the server of the test keeps the answer back until the last script has ended, and then gives it.
- **A limit only for a hang:** the two cases that start about twelve whole scripts each may take ten minutes instead of one. On a Mac with free time they take 12 to 19 seconds, so ten minutes is more than thirty times that; a case that needs longer hangs. When the old limit struck, the clean-up of the first case also ran into the second one.
- **The name of the case:** it now says too late instead of after five seconds.

## 1. Over-block

None.

## 2. Under-block

None. No case is gone and no assertion is changed.

## 3. Level-of-abstraction fit

In the one test file, where its own server decides when it answers.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None.

## 5. Interactions

An earlier change already waits until late answers are out before the next step begins. That stays and works with the new order.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails without a fault in the product is repaired, not repeated. Required outcome: the test of a server that is too slow gives the same result on a busy computer as on a quiet one. Failure prevented: a whole run is repeated for an answer that came in although it should have been too late. Guard: the late answer is held back by the order of events and no longer by a second clock. The stall itself cannot be made on purpose in a test, so no red case is claimed.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** earlier repairs of tests that start programs or wait for a slow server, by the name of this file and by meaning over landed changes and orders
- **Nearest record:** the landed change of 24 December 2026 that lets four test files wait longer for the program they start
- **Found:** a limit there ends only a hang; the same is done here
- **Differs:** there only a limit was too short. Here two clocks ran against each other, and a longer limit alone would not have helped.

## Constitution check

Run once (30 December 2026, 113 rules checked): two remarks. Two sentences were added to the paper after it; the test is unchanged.
- Judgment Within Floors, the limit of ten minutes: right, the paper gave no measure for it. Now it does: the two long cases take 12 to 19 seconds on a Mac with free time, and the limit is more than thirty times that. It decides nothing; it only ends a case that hangs.
- Rule 49, Constitutional Traceability: right, the paper did not name the standard. It is Zero-Failure, and it stands under the required outcome now. That the check was not made yet stood there because this was the check.

## Second-pass review

**Reviewer:** Echo Bugs (non-author) read the change, without running it: CODE PASS (30 December 2026). A late answer cannot reach a running script, and the test cannot wait for ever. All assertions prove the same as before. It asked for one addition, which is in: a question that arrives when its script has already ended is answered at once. The pass covers exactly that addition.
