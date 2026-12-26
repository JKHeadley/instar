# Side-Effects Review — Several Certified Releases in a Row No Longer Cut a Run

**Version / slug:** `group-chain-keeps-run`
**Change class:** correction — corrects: https://github.com/JKHeadley/instar/pull/4961 — surface: a full test run goes on when main moved by two version numbers and nothing else

## What this change holds

Harm. On 26 December 2026 two changes landed 26 seconds apart and made two release commits. A run survives one release alone; the second one cut a run on the fast test machine after 6 minutes 54 seconds, and it began again 81 seconds later. That is 8 minutes 15 seconds lost, nearly all that a second test machine had just gained, and its green always lands right behind another landing.
Smallest change. The walk from main back to the tested base already accepts landings and certified releases together. It now says yes as well when there were only releases. Two callers read that answer; four lines.
Left out. Bundling two landings into one release, any new check or setting, and any change to the landing itself, which already accepts several certified releases path by path.

## Decision points

Whether a run in progress goes on after main moved. The decision whether its green may land is not touched.

## Over-block and under-block

None more than before: an uncertified release, a release that touches another path, or a landing that shares a file still stops the run.

## Failure modes

If a commit cannot be read, the run is judged as before this change. If a release wrongly counted as certified, the run would go on, and the landing would still compare the releases path by path and refuse.

## Self-action

It lets a run in progress go on. It starts nothing by itself.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the existing walk keeps its limit of twelve steps.

## Signal vs authority

Unchanged. The change adds no check and no permission.

## Multi-machine posture

The coordinator alone decides whether a run goes on, for its own run and for a run on another machine, as before. Nothing is stored in a new place.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** every place that judges a run or a green after main moved, and the rule for releases in a row.
- **Found:** `releaseChain.ts` for the landing and `landingsLeaveRunAlone` for the run. The second one walked over releases already, but said no when no landing was among them.
- **Differs:** only that answer. No second walk is added.

## Constitutional review

One run, 113 standards, one possible finding, no change of the program.

- **Judgment Within Floors (the limit of twelve steps):** the limit is not new and is shared with the check at the landing, so a run is never kept that could not land. Each step costs reads from the code host while a run waits for its answer. The longest run so far met by landings, 27 minutes on the second machine on 26 December, saw four landings with four releases, that is eight steps. If thirteen ever came together, the run would begin again as today: time lost, nothing wrong let through. The number can be raised when a run is seen to reach it.

## Second-pass review

**simplestRobustRoute** Outcome: two landings close together cost no test run. Failure prevented: eight minutes of testing thrown away. The simpler route, letting the second landing wait for the first release, would hold every landing of the second machine for three minutes. Guard: cases for two releases, an uncertified one in first and in second place, a release that touches another path, and a landing before or after a release, for a run here and on another machine.

**Reviewer:** Ladder Operations, who did not write this change, read it on 26 December 2026: passed, no blockers (head dcd20bc9). The walk keeps its limit, still says no at an uncertified release and at a landing that shares a file, and unreadable stays unreadable. All three callers were looked up on main: the two that judge a run keep it at any number, the third, at the landing, says no when there were only releases, so those land only through the release proof, which is unchanged. The cases hold both sides, also with the uncertified release in first and in second place. One note that holds nothing: the log says `release-only` for one release and for several.
