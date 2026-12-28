# Side-Effects Review — A changed promise is added as one line instead of rewriting the whole file

**Version / slug:** `group-a-changed-promise-is-added-as-one-line`

**Change class:** correction — corrects: observed: on 27 December 2026 from 21:57 to 22:52 the agent server stood still for 43.6 seconds in all while it wrote the whole file of its promises again for each single change — surface: agent server, commitments

## Three questions

1. **Harm removed, and how often:** a change of one promise no longer makes the server write the file of all promises. On 27 December 2026 it stood still for 43.6 seconds within 55 minutes for this file alone, and nobody was answered in that time.
2. **Smallest change:** from 256 KB on, a change is one line in a file beside the store. The whole store is written at the first change after a start, at the first change after ten minutes, at 1 MB of lines and at a clean stop. The copy of the whole store in memory before each change is now a copy of its list.
3. **Left out on purpose:** moving old promises into an archive, a database, and a switch. A store under 256 KB is written exactly as before.

## What is known and what is inferred

- Known: an older version of the program reads only the whole file. After a clean stop it holds everything. After a crash that is followed by an older version, the changes since the last whole file are missing there: those of ten minutes, or of a longer time in which no promise changed again. The same holds when the last write of a stop fails. The older version notices that its file is behind, and other machines read again from the start.
- Known: a line that a crash cut off is lost, as the change that was being written is today. The log says so, the file with the lines is kept under the ending `.unused`, and other machines read the promises again from the start.
- Known: the step after an update that adds the owner to old promises reads the whole file only. It keeps the mark that ties the lines to the file, so no line is lost. A promise that was changed in those minutes can stay without the owner, which the program reads as owned by its own machine. When the running server saves over that step today, the result is the same.
- Known: a save is not forced through to the drive, before as after. A power cut can lose the last changes.
- Measured on an invented file of the size seen: in the middle of 59 changes one took 114 to 231 ms before (three trials) and 1.7 to 3.2 ms after (three trials). The longest single change was 0.8 to 2.5 seconds before and 0.04 to 0.4 after, on a busy disk. A start took 0.1 to 0.6 seconds with either.
- Known: when the file with the lines is gone, the promises in it are gone. The log says so, and other machines read again from the start.
- Known: the mark of a whole file is its time of writing in milliseconds. Lines of another file with the same mark would need two whole writes in one millisecond and a failed removal of the lines between them.
- Not measured: the running server. That its pauses get fewer is expected, not shown; it is read two days after the installation.

## What changes

- `src/monitoring/CommitmentTracker.ts`: `appendChanges` adds the changed promises as one line, with the mark of the whole file they belong to; `mayAppend` says when the whole file is due; `addAppendedChanges` reads the lines at a start and uses only those with the right mark; `undoPoint` copies the list and not every promise, since promises are replaced and never edited.
- the same file: `noteHighWaterSeq` keeps the small counter file up to date after each added line too, so a store that is behind is noticed; this now stands in the log.
- `src/core/BackupManager.ts`: where a backup takes the store, it takes the lines too, and takes them first. A restore of a backup without lines removes newer lines, which would come back on top; the backup made just before the restore holds them.
- `src/data/state-coherence-registry.json`: the second file is named beside the first.

## 1. Over-block

After an unusable line other machines read all promises again, even when only one was touched.

## 2. Under-block

A crash followed by an older version of the program misses the changes since the last whole file.

## 3. Level-of-abstraction fit

In the store of the promises itself, the only place that writes them.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

The three numbers (256 KB, 1 MB, ten minutes) only choose between two ways to write the same content. No promise is judged by them, so nobody has to weigh a case.

## 5. Interactions

The backup copies the lines before the store. When the store is written whole in between, it holds these lines already, and their mark no longer fits, so they are not applied twice. A failed write takes the change back, as before, and the next save writes the whole file.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Nothing to do and nothing to set.

## 6c. Delight the user

A change of a promise no longer costs a stop that grows with the number of promises.

## Self-action
A broken line repairs itself: the rest is loaded, the file is set aside, and the next save is a whole one. It happens once for each broken file and is said in the log.

## Simplest robust route
simplestRobustRoute: Required outcome: the cost of a change follows the change and not the size of all promises. A longer wait between saves is out, because a crash would then lose promises. Failure prevented: a server that stands still for its own bookkeeping. Guard: a test checks that a change leaves the store untouched and that a crash after it loses nothing.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine writes its own promises, and other machines read them through the server as before. Reason: machine-local file with the existing exchange between machines, which does not change.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Stop the server normally first: that leaves one whole file, which the older version reads. New is a second file beside the store: state/commitments.json.changes.jsonl. One line for each save: the mark of the whole file, the other fields of the store, and the changed promises. It is removed when the store is written whole.

## Seen before

- **Searched:** every reader of the file in the program, the scripts, the hooks and the pages
- **Found:** the store itself, the backup and one step after an update; other machines ask the server and never read the file
- **Differs:** an agreed design for an archive of old promises was never built. It would have made the file smaller but would still have rewritten it at each change; this takes its place.

## Constitution check

run once on 27 December 2026 at 23:17 on the text and code before the last repairs; the check completed. Six remarks:
- A missing file of lines was accepted in silence: repaired. It is noticed through the counter file, said in the log, and other machines read again from the start. A test covers it.
- A complete line without its line end belonged to a refused save and could come back: repaired. Such a line is not used. A test covers it.
- The step after an update that adds the owner reads the whole file only: known and named below. No line is lost, and a promise without the owner is read as owned by its own machine.
- The mark of a whole file is a time in milliseconds: named below with what would have to happen.
- A stop whose last write fails leaves lines behind: named below. The same version reads them at its next start.
- The effect on the running server is not measured: right. The paper now says expected, and when it is read.

## Second-pass review

**Reviewer:** Ladder Operations (did not write it) read the code twice. First reading: not yet, with three points: a first line that breaks off half way, the counter file that was no longer kept up to date, and a restore that let newer lines come back. All three are repaired and each has a test. Second reading of the final code: PASS. Asked what could be removed, the answer was: nothing found.
