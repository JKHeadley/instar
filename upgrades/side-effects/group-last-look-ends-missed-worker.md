# Side-Effects Review — A worker found in the last look at a test group is ended, and the group is looked at once more

**Version / slug:** `group-last-look-ends-missed-worker`

**Change class:** correction — corrects: observed: the check of main 22ef0c9e on 24 December 2026 ended red because one last look saw a process that was just starting or ending — surface: how the test line confirms that no worker of a finished command is left

## Three questions

1. **Harm removed, and how often:** the check of main of 24 December 2026 (46 minutes) ended red with two files as its only final failures. The repeat was green 27 minutes later. Meanwhile one other change lost a green full run and six minutes of the next one (about 17 minutes of test time). In the next check of main one of the two files needed a second try again.
2. **Smallest change:** if the last look finds a worker, it is ended, awaited for at most 5 seconds, and the same strict look decides once more. Beside it, one name is added to the diagnosis's own listing.
3. **Left out on purpose:** any longer waiting limit, a third look, and a repair of the test files alone: the same single look decides in real runs too.

## What is known and what is inferred

- Proven from the record: the failing case ended after 0.46 seconds, so the waits of 5 seconds before the last look were not used: the looks before it were empty. Only the last one named a leftover, "(node)".
- Proven: macOS puts a name in brackets when it cannot read the arguments of a process, as with one just starting or ending. In 115 listings on the same machine such names were common.
- Inferred: in the second file the listing took its own "(ps)" for a worker. That reading was repaired on 22 December 2026 in the first place only.
- Not reproduced: in 28 rounds on a quieter machine neither fault appeared. The check had a load of about 50. A green run shows that nothing breaks, not that the fault is gone.

## What changes

- `src/localVerify/orchestratorSeams.ts`: after "live" in the last look, the workers seen are ended, the existing wait of at most 5 seconds runs again, and the same look decides for good. Only numbers from a listing that shows the caller as leader of its group are signalled.
- `src/localVerify/diagnosisSeams.ts`: its own "(ps)" is no worker, as in the first place since 22 December 2026. A "(ps)" with another parent still counts.
- **A deliberate rule changes.** Since 20 December 2026 a worker seen in the last look was final. The old case "never discards a visible worker or consumes a later empty listing" said so. It is replaced by "ends a worker the last look finds, looks once more, and takes no third look".
- Why the protection holds: the rule exists so that no worker runs beside the full tests. "Quiet" still needs an empty group in the strict look.

## 1. Over-block

Fewer than before. A group is refused only if a worker is still there after it was ended.

## 2. Under-block

A process that hides from the second look as well would be missed, as it is today when it hides from the first.

## 3. Level-of-abstraction fit

The place that owns the group ends what belongs to it; the callers get the same two answers as before.

## 4. Signal vs authority compliance

The same authority over the same group of its own processes. No new target, no other group.

## 4b. Judgment-point check

No judgment: a process is in the listing or it is not.

## 5. Interactions

The deadline of a command is not touched. After a seen worker the answer takes at most one more wait of 5 seconds and one more look.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Fewer checks that end red for nothing.

## Self-action
bounded: one more round, only after a worker was seen; no loop and no timer.

## Simplest robust route
simplestRobustRoute: this is it: the function that gives the answer.

## 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine that runs tests; it works there after an install.

## Team posture
No person's content is involved.

## 8. Rollback cost
Revert the commit. nothing

## Seen before

- **Searched:** the run logs of 14 days for the two files, the history of both sources, and the tests that name them
- **Found:** the repair of 20 December for an unreadable last look and the one of 22 December for the listing's own name in brackets
- **Differs:** those treat a look that could not be read and one's own listing; this treats a real process that the earlier looks missed.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description. The change of the rule was agreed with them before.
