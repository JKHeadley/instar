# Side-Effects Review — The fold-marker hook test survives a hook that ends before it reads its input

**Version / slug:** `group-fold-marker-test-survives-early-exit`

**Change class:** no-behaviour-change — tests only: one test helper ignores a failed write to a hook that has already ended; the hook itself is not changed

## Three questions

1. **Harm removed, and how often:** on 24 December 2026 a full run of a group of three changes ended red after about 10 minutes although all 93,747 unit cases had passed. One write error outside every case ended the unit group. No file was named as failed, so nothing got a second try and the whole run must be repeated.
2. **Smallest change:** one line in the helper of this one test file, and one case that failed every time before.
3. **Left out on purpose:** the other test files that write to a program without such a line, and a second try for errors of this kind in the test line. Both are looked at separately.

## What is known and what is inferred

- Known: the kept report of that run holds one error, "write EPIPE", in this file.
- Known, reproduced with the real hook: without a session id the hook exits before it reads its input. If the test writes after that, the write fails outside the case.
- Concluded, not recorded in the run: on a full processor the test process was held up between starting the hook and writing to it.

## What changes

- `tests/unit/fold-marker-guard-hook.test.ts`: `runHook` handles an error on the input of the hook. The exit code and the output still decide each case.
- A new case gives the hook one mebibyte of input, more than a pipe holds. The hook exits without reading, so the write fails every time.

## 1. Over-block

None.

## 2. Under-block

A failed write is no longer reported by itself. Only the case without a session id can meet it, and that case checks the exit code and the output. In every other case the hook reads its input first.

## 3. Level-of-abstraction fit

The helper starts the hook and writes to it, so it is the place that can meet the error.

## 4. Signal vs authority compliance

No authority: a test file only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

Five other test files already handle this error in the same way.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
unbounded-self-action: no loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: the place where the error arose.

## 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

## Team posture
No person's content is involved.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the kept report of the red run, the hook's source, and the test files that write to a program's input
- **Found:** test files that already handle the error, each for a hook that may exit without reading
- **Differs:** this file did not.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), who found the place. Asked for on 2026-12-24; the answer is recorded in the pull request's description.
