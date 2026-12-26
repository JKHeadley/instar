# Side-Effects Review — The First Test Machine Takes Changes First That Leave the Second One Alone

**Version / slug:** `group-lane-order`
**Change class:** correction — corrects: https://github.com/JKHeadley/instar/pull/5182 — surface: a green of the second test machine is no longer lost to a landing it did not look at

## What this change holds

Harm. On 25 December 2026 the second test machine tested its first real change for 28 minutes, green, and the landing was refused: four other changes had landed meanwhile, the program had looked at the next two only, and the fourth touched shared files. The whole run was lost. Calculated on the 413 landings since 20 December, a third of all such runs would be lost and only 36 percent of the chances would land a change.
Smallest change. The second machine starts when two of all waiting changes are apart from its change, wherever they stand, and while it runs the first machine takes such changes first. By the same calculation 73 percent of the chances then land a change.
Left out. Looser handling of files that are only lists (5 points more, but it weakens a check), a larger fixed number (five gives 30 percent), any new setting, page or message.

## Decision points

The order in which the preferred machine takes ordinary changes, only while the second machine tests one. The landing check that refuses an untested combination is not touched and still decides.

## Over-block and under-block

A clashing change can be passed over, by the calculation about 1.3 turns of the first machine in all for each landing of the second. The limit is one run of the second machine: a change passed over once stops the next start beside it. A new commit on that change, or a restart, clears the mark. A change with the front mark or the throughput label is never passed over.

## Failure modes

If the file list of a change cannot be read or has 100 entries, it counts as clashing, as before. If only clashing changes wait, the first machine takes the next one and the second may lose its run, which costs time and nothing else. If the setting cannot be read, it counts as off.

## Self-action

It reorders waiting changes while the second machine runs, for one run at most for each change. It starts nothing by itself.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; passing over is limited to one run of the second machine for each change.

## Signal vs authority

Unchanged. The change adds no check and no permission.

## Multi-machine posture

The coordinator alone holds the queue and decides for every machine, as before. The mark on a change that was passed over lives in its memory only; after a restart it is empty and the ordinary order stands.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** the queue order, the front marks, the label for throughput and the landing check on main, and the description of the second lane.
- **Found:** the start rule of the second lane, which looks at the next two, and `landingApart.ts`, which says whether two changes are apart. Both are reused.
- **Differs:** the order while the second machine runs; no second rule for what clashes.

## Constitutional review

One run, 112 standards, four possible findings, none led to a change of the program.

- **Judgment Within Floors (two changes as the minimum):** the first machine lands three or four changes during one run of the second. With only one compatible change waiting, its next turn after that takes a clashing one and the run is lost. Two is measured, not guessed: on the 413 landings, two gives 73 percent of the chances a landing, three gives 69. The second machine is also meant for a full line only; with a short one the first machine is free soon.
- **Judgment Within Floors (one run as the limit):** the limit is there for the person who waits for the change that is passed over. One run is about half an hour. A second run in a row would double that, and the gain, one more parallel run, is small beside it.
- **Verify the State, Not Its Symbol (100 files):** the rule is not new. The code host returns at most 100 files, so a list that long may be cut. Such changes are rare, and the only loss is that the second machine does not take one.
- **Purpose Rule 2 (a restart clears the mark):** true and stated. The cost is at most one more run of waiting for each restart of the server, never a lost change or a lost result. The log line stays, so the history is not lost; writing the mark to disk would add a state to keep for a wait of half an hour.

## Second-pass review

**simplestRobustRoute** Outcome: a run of the second machine is rarely lost. Failure prevented: half an hour of testing thrown away by the third or fourth landing. The simpler route, a larger fixed number, was calculated: three gives 44 percent, five gives 30, because the lane then hardly ever starts. Guard: cases for the start, the order, the front mark, the limit of one run, a red main and the case where only clashing changes wait.

**Reviewer:** Ladder Operations, who did not write this change, read it in full on 25 December 2026: passed. The choice for the first machine is asked twice for one hand-over: the mark can be set again without harm, the log line comes once, and if the second machine's run ends between the two, the hand-over is dropped and the next pass chooses anew. With the setting off the order is as before, except beside a run that was given to the second machine earlier, as intended. Without a change that is apart the first machine takes the next one. One note that holds nothing: a change being handed out has no machine yet, and with the setting off that would compare as equal; both choices run after the hand-out is cleared, so it cannot happen today. Left for the next change of this file.
