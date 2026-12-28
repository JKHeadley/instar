# Side-Effects Review — Test Runs Can Keep Compiled Packages

**Version / slug:** `group-kept-compiled-packages`
**Change class:** capability — ladder: dark: monitoring.localVerify.laneShards.keepCode

## What this change holds

Harm. A full test run starts about 6,900 test files, each in a process of its own, and every process compiles the same installed packages again. Measured on 27 December 2026 on one machine, three runs each way with 60 files: 4.5 percent of the computing time of small unit files goes into it, 1.5 percent of the longer kinds.
Smallest change. With one setting a run tells Node to keep the compiled form in a store beside the runs. Node does this itself; the change only gives it a folder that every run reaches by the same way.
Left out. Off until it is set, on this machine only. No own cache is written, no test is skipped, and a run that finds the store over one gigabyte throws it away first.

## Decision points

One. Whether the test processes of a run use the store. Only the exact value `true` of the setting says yes; anything else, or a setting that cannot be read, means no. What counts as passed is unchanged.

## Over-block and under-block

None. Nothing is refused. A fault in the store means that a run compiles again, as before.

## Failure modes

A damaged entry of the store must never run. Tried by hand with Node 24.14.1 on 27 December 2026: one byte changed in the middle, the entry cut in half, emptied, and its head overwritten. Each time Node noticed it by its own checksums, compiled the package anew, and the answer was right. A changed package is compiled anew too; the case with a changed file shows it. If the store cannot be made or read, the run goes on without it. The size is looked at once, before a run; one run can go past it, and the next one empties the store.

## Self-action

None that is new. The store is written by the test processes of a run and emptied by the next run when it is over its size.

## Class-Closure Declaration

`unbounded-self-action`: guard, a run that finds the store over its size starts it empty (tests/unit/localVerify/keptCode.test.ts).

## Signal vs authority

Unchanged. No check is added, loosened or skipped.

## Multi-machine posture

machine-local BY DESIGN: compiled code fits only the Node version and processor that made it, and the gain is measured per machine. The store holds nothing that another machine needs; losing it costs one slower run.

## Team posture

There is no new permission.

## Rollback cost

Remove the setting: the next run compiles everything again. The store can be deleted at any time. Or take the commit back.

## Seen before

- **Searched:** the earlier trials of a compile cache since 19 December, the settings of the test lanes and all places that set `NODE_COMPILE_CACHE`.
- **Found:** trials in single runs, nothing in the program. With a plain folder no run found the entries of another, because Node remembers the path.
- **Differs:** one store for all runs, reached by a link inside each run.

## Constitutional review

One run on 27 December 2026, 113 standards, two possible findings, each answered:

- Judgment Within Floors (one gigabyte is a chosen number, and a useful store of 1.1 gigabytes would be thrown away): the program files of all installed packages are 6,617 files with 100 megabytes together, counted on 27 December. The limit is ten times that, so it is met by left-overs of old versions, not by useful entries. If it is met all the same, one run compiles again, which costs a few seconds.
- Bounded Blast Radius (the size is looked at only before a run, so a run can go past it): true, and the text said too much. It now says that one run can go past the limit and the next one empties the store. A watch during the run would cost more than the change saves.

## Second-pass review

**simplestRobustRoute** Outcome: a test run spends no time on compiling the same packages again. Failure prevented: a changed package that runs as its old self, or a store that grows from run to run. Simpler route: setting `NODE_COMPILE_CACHE` to one folder was tried first; each run has another path, so nothing was ever found again and the folder only grew. Guard: one case runs a second folder, a changed file and a store over its size with the real Node.

**Reviewer:** Ladder Operations, who did not write it, read the whole change on 27 December 2026: CODE PASS on df07a2b5. It asked that the first run after switching on, which only fills the store, is left out of the comparison.
