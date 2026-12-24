# Side-Effects Review — Group: more time for the second judge, and separate launches in a test

**Version / slug:** `group-second-judge-time-and-separate-launches`

**Change class:** correction — corrects: observed: 13 of 15 backup judgments since 21 December 2026 were given up at the five-second limit — surface: how long the server waits for the backup model when Jev cannot say whether a Telegram message asks for a stop

1. **Harm, one per member:** (1) From 21 to 23 December 2026 the backup of the emergency-stop judge gave no answer in 14 of 15 calls; 13 of them ended at its own limit of 5 s, one at a sign-in error. The message was then delivered as an ordinary one. (2) The test fold-call-isolation-gate-settings needed a second try in the check of main of 21 December 2026, 03:25 PT; it reported a leak of the locked-down launch.
2. **Smallest change:** one number: the limit of the backup call goes from 5 s to 6.3 s, what the first judge leaves of the 8 s the caller waits; the locked-down launch in the test gets a second home folder with its own marker file.
3. **Left out:** a longer wait for the whole judgment, because the lifeline gives its request up after 10 s; a lower threshold for the first judge; the program behind the test; the plugin case of the test, whose second install would double the longest of the three files. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The backup call of the emergency-stop judge is given up after 6.3 s instead of 5 s | group-second-judge-time-and-separate-launches.md | upgrades/side-effects/second-judge-time-and-separate-launches.eli16.md |
| The two launches of the test no longer share a marker file | group-second-judge-time-and-separate-launches.md | upgrades/side-effects/second-judge-time-and-separate-launches.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared. The second member changes a test helper only.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. One changes a limit in the server, the other a helper that only tests load.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** none. Nothing is refused.
2. **Under-block:** a backup answer that takes longer than 6.3 s is still lost, and the message goes through as an ordinary one, as today.
3. **Level of abstraction:** the limit changes at the call that was given up; the outer limits stay.
4. **Signal vs authority:** no new authority. What a yes or a no leads to is unchanged.
5. **Interactions:** first judge 1.5 s and backup 6.3 s make 7.8 s, inside the 8 s of the caller and the 10 s of the lifeline.
6. **External surfaces:** the same call to the same model and account; it may run 1.3 s longer. No route, setting or stored format changes.
7. **Multi-machine posture:** the judgment runs on the machine that received the message; the test keeps its files in its own temporary folder.
8. **Rollback cost:** revert the commit, or one member's files. Nothing stored has to be repaired.

## Self-action

unbounded-self-action: no loop, timer or retry is added.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Differs:** #4931 made the backup run at all and did not touch its limit; #4673 made the overlap in the test possible, and that part stays.

## Constitution check

Checked on 24 December 2026, each change on its own. The point raised for the test (why nothing is shared between machines) is answered in its record. The one point for the stop judge (Judgment Within Floors: 6.3 s is not shown to be necessary) has this answer: the caller drops the judgment at 8 s; 1.5 s and 6.3 s make 7.8 s, and the 0.2 s left are for the work around the two calls.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The second judge of a stop request gets a little more time

### Three questions

1. **Harm removed, and how often:** the backup of the emergency-stop judge gave no answer in 14 of 15 calls from 21 to 23 December 2026; 13 of them ended at its own limit of 5 s, 1 at a sign-in error. The message was then delivered as an ordinary one.
2. **Smallest change:** one number: the limit goes from 5 s to 6.3 s, what the first judge leaves of the 8 s the caller waits.
3. **Left out on purpose:** a longer wait for the whole judgment (the lifeline gives its request up after 10 s), and a lower threshold for the first judge (no unsure answer was among the 15 calls).

### What is known and what is inferred

- Known: the call records give "timeout" for 13 of the 14 failures and a sign-in error for one.
- Known: of 1,348 short answers of the same model in seven days, 56 percent came within 5 s and 70 percent within 6.3 s. So about 4 of the 13 would have been answered in time, the others not.
- Known: every one of the 15 calls followed an error of the first judge.
- Not known: whether any of the messages was meant as a stop; none was reported.

### What changes

- `src/core/emergencyStopJudge.ts`: the limit of the backup call is 6.3 s, with the reason beside it.
- `tests/unit/emergency-stop-judge-routing.test.ts`: a new case checks the number that the backup call is given.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A backup answer that takes longer than 6.3 s is still lost, and the message goes through as an ordinary one, as today.

### 3. Level-of-abstraction fit

At the call that is given up. The outer limits stay where they are.

### 4. Signal vs authority compliance

No new authority. The backup could already answer yes or no; it is given up later.

### 4b. Judgment-point check

No new judgment. The question, the model and what follows from the answer are unchanged.

### 5. Interactions

First judge 1.5 s + backup 6.3 s = 7.8 s, inside the 8 s of the caller, inside the 10 s of the lifeline. Exact stop commands are recognised before this judge and do not wait. A message whose judges are both slow arrives up to 1.3 s later than today, about 2 s before the lifeline would give up.

### 6. External surfaces

The call to the backup model is the same one, on the same account; it may run 1.3 s longer.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

A message that may ask for a stop is understood more often. When both judges are slow it is delivered up to 1.3 s later than today.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: the limit of the call that was given up.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine; the judgment runs on the machine that received the message.

### Team posture
The message is judged as before; nothing more is read or kept.

### 8. Rollback cost
Revert the commit. Nothing new is stored.

### Seen before

- **Searched:** the decision records and call records since 21 December, the limits of the caller and of the lifeline, the specification of the judge, and the change that gave the backup its account (#4931)
- **Found:** #4931 made the backup run at all; the specification names the 8 s and leaves the limit of the backup open
- **Differs:** #4931 did not touch the limit.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), who also recommended this change. Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: A locked-down test launch gets its own home folder

### Three questions

1. **Harm removed, and how often:** fold-call-isolation-gate-settings needed a second try in the check of main of 21 December 03:25 PT. It reported that the locked-down launch had loaded the key helper.
2. **Smallest change:** the locked-down launch gets a second home folder with the same content and its own marker file.
3. **Left out on purpose:** the program; the plugin case, because a second install would double the longest of the three files; a longer wait between the launches, which would only make the overlap rarer.

### What is known and what is inferred

- Known: both launches used one marker file, and the first launch is stopped the moment the marker exists.
- Inferred: that a helper started once more by the first launch wrote the marker after it had been cleared. The proof run builds in exactly that.
- Checked: when the locked-down launch really loads the settings, the test is still red.

### What changes

- `tests/integration/foldCallIsolationGateHarness.ts`: the second home folder, as named above.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None new. A real leak writes the marker of the new folder and is reported as before.

### 3. Level-of-abstraction fit

The helper file holds the two launches for all three test files.

### 4. Signal vs authority compliance

No authority: a test file only.

### 5. Interactions

None. The two launches no longer share a file.

### 6. External surfaces

None. Nothing the owner sees or taps changes.

### Self-action

unbounded-self-action: no repeat.

### Simplest robust route

simplestRobustRoute: this is it: the existing function that makes a home is called once more.

### 7. Multi-machine posture

machine-local BY DESIGN: a test keeps its files in a temporary folder of its own run and removes them at the end; nothing is there to share.

### Team posture

No person's content is involved.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the test log since 1 December and the history of this file on main
- **Found:** #4673, which stops the first launch at its marker to save 30 seconds. That made the overlap possible.
- **Differs:** that part stays as it is; only the files named above are adjusted.

### Constitutional review

The review of the constitution, run once on 24 December 2026 on this record, raised one point: the record gave no reason why nothing is shared between machines. Added.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
