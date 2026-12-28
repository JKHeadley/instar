# Side-Effects Review — A test hands git a large input as a file

**Version / slug:** `group-a-test-hands-git-a-large-input-as-a-file`

**Change class:** no-behaviour-change — tests only, no product code

## Three questions

1. **Harm removed, and how often:** one test case hung for its whole limit of 30 seconds and was red on 27 December 2026, beside a change that does not touch it. The same case hung on 19 and on 22 December 2026. Each time a full test run had to be done again or a second try was needed.
2. **Smallest change:** the preparation of this test writes the 80 thousand bytes into a file and gives git the name of the file, instead of pushing them through a pipe. Two lines and a comment.
3. **Left out on purpose:** the calls in the program itself that hand an input to another program. How large their inputs get was not measured here; that is a question of its own. No other test was changed.

## What is known and what is inferred

- Known from a trial on a Mac, a plain loop without any of our code: with 80,000 and 400,000 bytes the blocking call hung once or twice in about 2,000 calls, with Node 22 and with Node 24. With 60,000 bytes it did not hang in 2,157 calls.
- Assumed: the border is the size of a pipe on macOS, 64 KB. The trial only shows that 60,000 bytes never hung and 80,000 sometimes did.
- Not known: why it stands still, in Node or in the system.
- A test that fails on purpose without this change is not possible, because the fault is this rare. The red runs are the three real ones.

## What changes

- `tests/fixtures/designPolicyGitRepo.ts`: `commitObjects` writes each tree into a file inside the `.git` folder of the invented repository, and git reads it from there. The objects are the same as before.

## 1. Over-block

None.

## 2. Under-block

Another test, or a call of the program, that pushes a large input through such a pipe could still hang.

## 3. Level-of-abstraction fit

In the preparation of the test, the only place that hands git so much at once.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None.

## 5. Interactions

The two test files that use this preparation, `design-policy-git-inspection` and `design-policy-cli-lifecycle`, stay as they are.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: the case fails only when the inspection is wrong. A longer limit is out: the call stands still and does not end by itself. Failure prevented: a red run beside a change that has nothing to do with it. Guard: the case itself, which still builds a tree of 2,001 files.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the runs that stood still, and the preparation of this test
- **Found:** the same call each time, with about 80,000 bytes
- **Differs:** the other calls of this preparation hand over no large input.

## Constitution check

run on 27 December 2026 on an earlier version of this text: one note. It said that 64 KB was treated as proven, while the trial only shows 60,000 bytes without and 80,000 bytes with a hang. That is right; the text now says what was measured and what is assumed, and that the calls of the program itself were not measured.

## Second-pass review

**Reviewer:** No Security Stalls (non-author), PASS on the code: one file name is safe, because the inner trees are stored before the outer file is written and git has read it when the call returns; the bytes stay the same; no assertion changes.
