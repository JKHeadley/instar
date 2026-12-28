# Side-Effects Review — A Borrowed Computer Can Stand In When The Fast One Is Away

**Version / slug:** `group-borrowed-machine-stands-in`
**Change class:** capability — ladder: dark: monitoring.localVerify.routineMainDispatch.secondLaneOutside

## What this change holds

Harm. The fast test machine is a laptop and travels. On 28 December 2026 it was about to leave the line for a day; a borrowed machine could not have carried one full run, because a run there started only while the laptop tested another change. This machine alone needed 24 to 61 minutes a run over six days.
Smallest change. With the reservation for the preferred machine off, `secondLaneOutside` counts too: a change this machine tests itself has its long part run there.
Left out. No new switch, nobody is asked for a machine, no second run at a time. Checks of main and changes that need a Mac stay here.

## Decision points

One. **Does this change have its tests run by the outside program?** Before: only as the second change beside one run on the preferred machine. Now also: the reservation is off by an explicit `false`, main is healthy, the files need no Mac, and it was not tried there before.

## Over-block and under-block

Under-check: none. The same tests run, and the same rules decide whether a result from outside counts. Over-check: a red outside costs one more full run here, as before.

## Failure modes

No answer: this machine tests the change in full and nothing goes out for an hour. The program is not there: the same. The setting is missing or cannot be read: nothing goes out. The preferred machine still answers: it gets the change, as before.

## Self-action

None added. The pause after silence and the day off after false reds are the existing ones.

## Class-Closure Declaration

`unbounded-self-action`: guard, with the reservation off the change goes to the borrowed machine (tests/unit/localVerify/peerVerifier.test.ts).

## Signal vs authority

Paths, the state of main and the number of runs are plain facts. The outside program only answers; this machine decides whether the answer counts.

## Multi-machine posture

machine-local BY DESIGN: only the machine that leads hands out tests, by its own settings. After a change of lead the new leader does the same if it has the same settings.

## Team posture

There is no new permission.

## Rollback cost

Take the setting out (read live). Or take the commit back; no stored data depends on it.

## Seen before

- **Searched:** the second lane, the outside run, and the way the preferred machine is taken out of the line.
- **Reused:** the existing check for a confirmed travel fallback decides whether that machine rests.
- **Found:** the outside run and all its rules exist; only the condition that another change must run on the preferred machine kept it from standing in.
- **Differs:** no new way and no new switch.

## Constitutional review

One run on 28 December 2026, before the test results were in: 113 standards, seven findings, each answered; one of them changed the program.
- **Verify the State, Not Its Symbol** (an unreadable reservation counts as off): right, repaired. Only an explicit `false` counts now, by the check that already exists for the travelling machine; a missing or unreadable value sends nothing out. A case holds this.
- **Judgment Within Floors** (one run at a time): not a limit of this change. Without the reservation the line tests one ordinary change at a time, as it did before.
- **Judgment Within Floors** (a change goes out only once): unchanged. After a red or no answer the second run is the full one on our own machine, whose word counts; a second try outside would only make the change wait longer.
- **Judgment Within Floors** (the pause of an hour, and of a day after false reds): unchanged existing limits of the outside run. This change adds no number.
- **Always a Multi-Machine Entity** (the settings are local): written down in the posture. A machine that takes the lead without the setting tests as today, only slower; no result is lost.
- **Serves a Team** (whose changes a borrowed machine receives): the same as today. The change is public in the repository before its test begins, and the borrowed machine gets no key, message or record.
- **Maturation Path** (no date for switching on): it is a reserve for the days the fast machine is away, not a feature on its way to everybody. It is chosen on such a day and taken out afterwards; the first use is read run by run against the rules of the outside run.

## Second-pass review

**simplestRobustRoute** Outcome: with the fast machine away, changes still land every 20 to 25 minutes and this machine stays usable. Failure prevented: 24 to 61 minutes a run on the machine that answers people. Simpler route: let this machine test alone; it is what happens today and too slow. Guard: one run at a time, a red is always repeated here, silence pauses it for an hour.

**Reviewer:** Ladder Operations, who did not write it, read the whole change on 28 December 2026: CODE PASS on 6e4c703f, carried to 4e343f57, where only a comment differs. The final head f2b08809 differs from it in one test case alone: the clock now runs while a change is tested, as it does in life. With the reservation on nothing changes, and only an explicit false opens the new way. A setting changed during a run is refused as before.
