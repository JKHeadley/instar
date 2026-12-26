# Side-Effects Review — Main Is Checked Once a Day at Night

**Version / slug:** `group-main-nightly`
**Change class:** correction — corrects: observed: with monitoring.localVerify.mainCheckByClock on, the coordinator ran six full checks of main a day on 25 and 26 December 2026, about 205 minutes with no free processor, mostly while people and builds needed it — surface: one such check a day, due from 02:00 at night

## What this change holds

Harm. The coordinator repeats the full test of main every four hours, although each change was already tested in full on the fast test machine before it landed. That is six runs and about 205 minutes a day with the processor completely full; builds wait and the server answers late. Since 11 December 2026 about 225 such runs found no real fault: 197 green, 13 stopped by an error, 15 red, all 15 from unsteady tests.
Smallest change. With `monitoring.localVerify.mainCheckByClock` on, this check is due once 02:00 at night has passed since the first landing the coordinator has not checked itself, and it stays due until it is done. The limit after which an unchecked main counts as doubtful is 30 hours in this mode instead of 6. No new setting. With the switch off nothing changes.
Left out. Any change to what a check runs, to its repeat after a red, to the test before a landing, a setting for the hour, and a count of single cases per run.

## Decision points

When a healthy main is due for its next own check, and after how long without one it counts as doubtful. Whether a change may land is decided as before.

## Over-block and under-block

Less than before: landings are held for a missing own check after 30 hours, not after 6. A red main holds them as before.

## Failure modes

A faulty test machine that reports green without testing properly is found up to a day later than now instead of within about six hours. Each run still has to report every test file, or it is not green. If the machine is busy or off at 02:00, the check stays due; after 30 hours main counts as doubtful. From 02:00 until the check is done, landings go on but get no credit for main, as before behind the four hours. If the coordinator also tests changes as a second lane that night, a run in progress is finished, then the check of main goes first, then the lane goes on; the existing order does this once the oldest unchecked landing is 90 minutes old. If the switch cannot be read, the old short times apply. On the two days a year when the clock is changed there is one due moment a night as well.

## Self-action

It lowers how often an existing check starts by itself, from about six times a day to once.

## Class-Closure Declaration

`unbounded-self-action`: closure guard (ratchet, `tests/unit/localVerify/mainHealth.test.ts`). The case "one check a day, due from 02:00 and not before" fails if the clock orders a second check in the same day.

## Signal vs authority

Unchanged. The change adds no check and no permission.

## Multi-machine posture

machine-local BY DESIGN: the record says what this machine tested itself. Shared, one machine's green would count as another's, and comparing the two is how a faulty machine is found. Nothing is stored in a new place.

## Team posture

There is no new permission.

## Rollback cost

Set the switch to false, or reinstall the previous version. Nothing is stored. If main has then gone unchecked for more than six hours, it counts as doubtful at the next look and landings wait until one full check is green, about an hour. A case holds this.

## Seen before

- **Searched:** every place that reads the 6-hour limit or the 4-hour clock, and earlier changes to them.
- **Found:** #5027 (landings share one check) and the change that let only the clock order it, which set the clock from 2.5 to 4 hours.
- **Differs:** both left the number of checks at six a day. The same clock is used; only its hour and the limit behind it change.

## Constitutional review

One run on 26 December 2026, 113 standards, two findings, both from Judgment Within Floors, about the fixed numbers:

- **Why once a day from 02:00, and not whenever there is room.** 02:00 is when the check becomes due, not the only time it may run. A main that is red or doubtful still gets its check at once at any hour, and a check can still be asked for by hand. The program does not start one by day because a check takes the whole machine for 26 to 50 minutes and cannot be stopped once somebody needs it. A program that guesses quiet times would be a new part for a check that found nothing real in about 225 runs.
- **Why 30 hours.** It is the existing limit of 6 hours moved by one day: 24 hours between two checks plus the same 6 hours for the check, one repeat and a busy machine. It stays because it catches a test machine that says green without testing; greens from that same machine are not independent evidence against it. If the coordinator was off longer, the check is due when it is back, and one green check ends the wait.

## Second-pass review

**simplestRobustRoute** Outcome: the coordinator is free by day and main still has a second witness. Failure prevented: about 170 minutes a day of a full machine for a check that has found nothing real since 11 December. The simpler route, removing the check, would leave a broken test machine unnoticed for good. Guard: cases for the day, the busy night, a machine that is off at the hour, the switch turned off, a check that must stay here, and both changes of the clock.

**Reviewer:** Ladder Operations, who did not write this change, read it on 26 December 2026: passed (draft 5a92a42a; the sealed commit differs only by the papers). The due time, the switch turned off by day, no handing over to another machine once due, and the clock-change days were read with the places that call them. The grouping of waiting changes takes the smaller of two values, so the 30 hours do not delay the check. No place reads the 6 hours past the new function.
