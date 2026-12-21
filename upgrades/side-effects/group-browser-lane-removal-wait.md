# Side-Effects Review — One test case waits for the folder removal it checks

**Version / slug:** `group-browser-lane-removal-wait`

**Change class:** correction — corrects: observed: on 2026-12-20 the full run of #4887 on one machine failed tests/unit/browser-lane.test.ts at the check that the warm-up folder is gone, although that change touches no browser file; the case moves a simulated clock while the folder is removed by real disk work — surface: that one case

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/unit/browser-lane.test.ts, one case | this record | one screen of this commit; receipt named in the description |

## Cause

`warmChrome` waits for the folder removal or for its deadline, whichever comes first. In this case the deadline runs on simulated time that moves 10 ms a step, so its whole 400 ms budget passes in very little real time. The removal is real disk work. On a slow disk the deadline comes first, the warm-up answers, and the case looks at a folder that is still being removed.

Reproduced on main 610afc17: with 150 ms added before the removal, this case fails with the recorded message and the other 29 pass.

## Decision points

- **Where to fix it:** in the test. In real use the removal has up to 20 seconds, and a leftover temporary folder does no harm, so `tests/setup/browserLane.ts` stays as it is.
- **How to wait:** the case watches the real removal and waits for that call to finish. A longer simulated budget would only make the failure rarer.
- **What still fails:** a warm-up that never asks for the removal, asks for another folder, or whose removal leaves the folder in place.

## Self-action
unbounded-self-action: none; no controller, loop or timer, and no source file changes.

## Signal vs authority
No authority added. One test only.

## Multi-machine posture
Not a verifier change. The test runs on whichever machine runs the suite.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of browser-lane.test.ts and browserLane.ts, and the daily failure tables of 19 and 20 December
- **Found:** #4881 (2026-12-20) added this case with its simulated clock; the failure in the full run of #4887 is the first on record
- **Differs:** no earlier change looked at the removal; #4881 wrote the case with a simulated clock and left the real disk work outside it

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-21: concurs. The recorded failure matches the reproduction, waiting for that exact call keeps both the folder check and the real deletion, and the control with no deletion still fails. It found no second case in the file with the same race. Limit it named: the timing explanation fits the failed run's record, but that record alone cannot prove the disk was slow.
