# Side-Effects Review — A Finished Test Run Clears Its Folders Together

**Version / slug:** `group-run-folders-go-together`
**Change class:** correction — corrects: observed: on 24 December 2026 the end of a full run on the M5 took about 8.5 seconds, 4.1 of them for the checkout and 3.4 for one temporary folder, one after the other — surface: a finished run removes them at the same time and the next run can start sooner

## What this change holds

Harm. When a full run is over, the machine clears its folders one after the other: about 8.5 seconds on the M5, more than a hundred times a day, and the next run waits. `git worktree remove` takes the longest, because it first reads the whole folder to look for changes.
Smallest change. The folder of the run is deleted directly, at the same time as the temporary folders. The git command of today still runs after it: it then only drops its own entry, and if the direct deletion failed it does the whole work as today.
Left out. A failed run keeps its folder and its evidence as before. The sweeps of old folders do not change.

## Decision points

None is added. Which folders may go is decided as before: only folders of this run, and only while the root of the attempt is still its own.

## Over-block and under-block

The same folders go and the same stay. The direct deletion passes the same check of the path as the git command: only the verify folder and the temporary folders of the runner. git refused to remove a folder with changed files before; then the folder was deleted directly in the next step, so the result is the same.

## Failure modes

If the direct deletion fails, the reason is logged as `cleanup-failed` and the git command removes the folder as today. If one temporary folder cannot be removed, the others still go, as before. The run ends only when all deletions are over. If the machine stops in the middle, the next start sweeps the rest, as today.

## Self-action

None.

## Class-Closure Declaration

`unbounded-self-action`: n/a, a finished run removes the same folders as before, once.

## Signal vs authority

Unchanged. The change adds no check and no permission.

## Multi-machine posture

machine-local BY DESIGN: each machine clears the folders of its own test run; nothing about it is shared. An update replaces the whole installed package.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** the history of main for the clean-up at the end of a run, the open pull requests, and the finished packages of the other sessions.
- **Found:** the clean-up has worked in this order since the runner was built; later changes added the check of the attempt's own root and the kept evidence. #5146 of 24 December shortened the start of a run. Nobody else is changing this part.
- **Differs:** this change shortens the end of a run and leaves the checks in place.

## Constitutional review

One run on the final text, 112 standards, one finding: an irreversible act follows its durable cause. The check could not see that the deletion rests on a recorded cause.
- **Answer:** the change deletes the same folders at the same moment as today, and today's step also ends in a direct deletion when git refuses. The folders hold only a checkout that git can make again and temporary files; the source of both, the commit, stays on the server. If the machine stops before the result is stored, the run is repeated, as today. A failed run, whose folder is the only evidence, is not deleted.
- *Structure beats Willpower* fits: the check of the path stays in the code, in both ways of deleting.

## Second-pass review

**simplestRobustRoute** Outcome: the next full run starts sooner. Failure prevented: seconds lost after each run to clearing folders one by one. The other route, giving the result first and clearing later, would let the next run start while the disk is still busy and would need a new state. Cost: none known. Guard: a case checks that the folders go together and that git comes last, one checks the way back, and one uses the real git.

**Reviewer:** Ladder Operations, who did not write this change, read the end of a run in full on 25 December 2026: a failed run keeps its folder and evidence as before, every deletion passes the same path check, and nothing is still being deleted when the run returns.
