# Side-Effects Review — The two slowest unit test files start first

**Version / slug:** `group-slowest-unit-files-first`

**Change class:** no-behaviour-change — tests only: the two slowest unit test files start first instead of last

1. **Harm, and how often:** on the main test machine the unit tests end with two files of 128 and 127 seconds (its own recorded times, 24 December 2026). Without recorded times vitest starts big files first, and these two are tiny because their cases come from a shared helper, so they start last. On a rented server on 23 December they started at 375 of 424 seconds and ran alone for the last 30. For the main test machine it is calculated, not seen: eight of ten workers have nothing left to do, for up to about 90 seconds, in every full run.
2. **Smallest change:** the unit test configuration puts these two files first and leaves every other file where it was; about ten lines. It takes no test away.
3. **Left out:** an order by measured time for all files: the times are not handed to the test process, a rented server has none, and by the same calculation it would bring only about 8 seconds more. Also left out: the number of workers, and any change to what the two files test.

## What this composition holds

One member, which is this record. Plain explanation: `upgrades/side-effects/slowest-unit-files-first.eli16.md`.

## Summary

Tier 1. `startFirst` moves the files named in `tests/setup/slowest-first.ts` to the front of the list that vitest has already sorted. `vitest.config.ts` uses it through vitest's own setting for the order. No test is removed and no expectation changes.

## Decision points

- **Why two names by hand:** they stay right as long as the two files are the slowest by far; the next one takes 73 seconds and starts early already. A test fails if one of the names no longer exists.
- **Why not make the files bigger or split them again:** the order is the cause; the files are fine.
- **Which setting removes it?** None. A revert does.

## Side-effects questions

1. **Over-block:** none. It blocks nothing.
2. **Under-block:** a new slow and small file is not found by itself. It would show at the end of a full run, as these two did.
3. **Level of abstraction:** vitest's own place for the order of files, beside the worker count of the same configuration.
4. **Signal vs authority:** none. It changes when a file runs, never whether.
5. **Interactions:** the way a run is split over several processes is not touched; a process that has neither file keeps its order. Vitest's switch for a random order no longer changes the file order of the unit tests; no script uses it. Two heavy files now run at the start, beside the integration and end-to-end tests, instead of alone at the end; a file with a tight time limit could feel that. The full run of this change shows it.
6. **External surfaces:** none. No installed file changes.
7. **Multi-machine posture:** the same order on every machine that runs the unit tests, rented servers included.
8. **Rollback cost:** revert the commit. Nothing is stored.

## Self-action

unbounded-self-action: closure n/a. No loop, timer or retry.

## Seen before

- **Searched:** the history of `vitest.config.ts` and of the two files, and the planner of the full check for a use of recorded times.
- **Found:** #4703 of 14 December split the one guard test into three files, so that they can run side by side; that made them small, and so late. The planner spreads integration and end-to-end files by recorded time over their processes; the unit tests run in one process and have no such order.

## Tests

`tests/unit/test-lanes-config.test.ts`, three new cases: the named files exist; they come first, nothing else moves and nothing is lost; and the real configuration hands vitest that order.

## Constitution check

One run on this record, completed on 24 December 2026 at 02:21 Pacific, 111 standards, two possible findings. Both make the same point: two names by hand grow old, and an order from recorded times would not.

- **Judgment Within Floors.** The point is right, and it is a choice, not a limit: the list refuses nothing, and a third name is one line. Every file still runs. A slow file that is missing costs time only.
- **No Manual Work.** An order from recorded times needs the full check to hand its times to the test process, which is a change of the check itself, and a rented server has no such times. By calculation it would bring about 8 seconds more than the two names. Every full check already writes its slowest files to its own log, so the next one of this kind can be seen there. The order by recorded times stays the next step if a third file appears.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. It read the change and the code of vitest 2.1.9 on 24 December 2026 at 02:22 Pacific: pass on the code. Every file still runs exactly once, only the time of its start changes, and the split of a run into parts is inherited unchanged. Two notes: vitest's switch for a random order no longer has an effect on the file order of the unit tests, and nobody is known to use it; and the case that loads the real configuration had to be measured, because the push check allows ten seconds for a case: it takes 475 milliseconds.
