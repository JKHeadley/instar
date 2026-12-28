# Side-Effects Review — One More Try Inside The Run

**Version / slug:** `group-one-more-try-inside-the-run`
**Change class:** capability — ladder: dark: monitoring.localVerify.laneShards.oneRetryUntil

## What this change holds

Harm. From 14 to 28 December 2026, 26 full test runs of a change failed on one or two cases, and the same change passed its next full run untouched. Each cost about ten minutes of the test machine.
Smallest change. The repeat of a failed test file alone exists already, but not for files that use the changed code. Until a named time, at most 48 hours ahead, such a file may have it too: at most two failed cases in the run, 60 seconds for the whole repeat.
Left out. A test file the change edits, a case saved before in these 48 hours, an error outside any test, the check of main. Off until a time is set.

## Decision points

One. Whether a failed test file that uses the change may be repeated alone. Until the named time: yes, if at most two cases failed in the whole run, the failure is inside a test, the change does not edit the file and none of its cases was saved before in 48 hours. The repeat counts only if every failed case passes by name and the same cases were skipped.

## Over-block and under-block

Less than before while it is on: a chance failure no longer sends a good change back. What it still sends back is one line with the reason.

## Failure modes

A fault of the change that shows only sometimes can pass on the second try. In the two weeks counted, one of the 26 cases was red on main later; the change of that run had not touched anything that test uses. Against it: the limits above, one line per try, and the end after at most 48 hours. Every saved case gets an owner the same evening, who looks for its cause; a pass on the second try is not taken as proof that the test is sound. If the file of earlier tries cannot be read, there is no try and the run is red as before.

## Self-action

One that is new: a run writes one line per try, or per red file without a try, into one small file beside the recorded times, at most 500 lines; in the ten days counted 104 lines would have been written. It starts at most two short repeats.

## Class-Closure Declaration

`unbounded-self-action`: guard, one try per case in 48 hours, at most two cases per run and 60 seconds (tests/unit/localVerify/orchestrator.test.ts).

## Signal vs authority

A failure that passes on its one repeat no longer decides the run while the trial is on. It stays visible: the run names the file as repeated, and the line keeps its first error.

## Multi-machine posture

machine-local BY DESIGN: the setting and the file with the tries belong to the machine that runs the tests, because the load that causes chance failures is its own.

## Team posture

There is no new permission.

## Rollback cost

Remove the setting: the next run repeats only as before. It also ends by itself at the named time. Or take the commit back.

## Seen before

- **Searched:** the existing repeat of a failed file, its conditions, the repeat with evidence from main, and the repeat of a red main check.
- **Found:** the repeat exists and refuses every file whose imports reach the change, unless main has shown the same failure before.
- **Differs:** the same repeat, with one more way in that closes by itself. No second mechanism.

## Constitutional review

One run on 28 December 2026, before the test results were in: 113 standards, four findings, each answered.
- **Zero-Failure** (a pass on the second try is no proof): agreed and written down. Every saved case is a line with its first error and gets an owner the same evening who looks for the cause. The same case is not saved twice within 48 hours.
- **Judgment Within Floors** (why two cases, 60 seconds, 48 hours): the limits are narrow on purpose. They are what is being tried, and a wider trial would let more slip through before anybody has counted.
- **Structure beats Willpower** (an unreadable list allows a second saving): repaired in the program. Without a readable list there is no try. The 500 lines cover about seven weeks at the measured rate.
- **Maturation Path** (what comes after the trial): added. It stays only if no real fault was let through and full runs were saved; otherwise it is removed.

## Second-pass review

**The end of the trial:** it stays only if no real fault was let through and full runs were saved; otherwise the code is removed. Whoever switches it on counts minutes saved, tries per 100 runs and faults let through. The limits of two cases, 60 seconds and 48 hours are set narrow on purpose and are part of what is tried.

**simplestRobustRoute** Outcome: a single chance failure costs a minute and not a whole run. Failure prevented: a second full run of about ten minutes, 26 times in two weeks. Simpler route: repeating every failed file was considered; it would also repeat a test the change edits, where a failure is most likely real. Guard: at most two cases, one try, 60 seconds, 48 hours.

**Reviewer:** Ladder Operations, who did not write it, read the whole change on 28 December 2026: CODE PASS on 99ed8691. The first version noted a save after the first of two passes, although the second could still fail; the line is now written once, after the last pass, and the 60 seconds hold for the whole repeat.
