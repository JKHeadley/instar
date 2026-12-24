# Side-Effects Review — Group: slow starts and a named reason

**Version / slug:** `group-slow-starts-and-a-named-reason`

**Change class:** no-behaviour-change — tests only: longer time limits in two test files, and one assertion in a third prints the reason that the run row already holds; no product file is changed

1. **Harm, one per member:** two test files ran out of time in one red check of main on 24 December 2026 at 01:24 PT; no fault in the product was found. One other red check, of 23 December at 23:53 PT, cannot be explained, because the test did not print the reason it held.
2. **Smallest change:** three times the time for four cases of one script and for two waits; one assertion prints the error field of the same row.
3. **Left out:** each member's own list is in its section below. The second member repairs no failure. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Four cases of one script and two waits of one session test have three times as long | group-slow-starts-and-a-named-reason.md | upgrades/side-effects/slow-starts-and-a-named-reason.eli16.md |
| One assertion prints the error field of the row it already holds | group-slow-starts-and-a-named-reason.md | upgrades/side-effects/slow-starts-and-a-named-reason.eli16.md |

The two members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only one of them exists.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head. The file of the second member starts the built program, which the machines for focused runs do not have; its first real run is the full check.
- **Interactions between the members:** none.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** none; no product file is changed.
2. **Under-block:** a script or a session that hangs is noticed later: by at most a minute for a case of the first file, and by at most 30 seconds for each of the two waits.
3. **Level of abstraction:** the numbers stand where the tests wait; the reason stands in the row the test already holds.
4. **Signal vs authority:** no authority: test files only.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** none.
7. **Multi-machine posture:** machine-local BY DESIGN: the same on every machine that runs these tests.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Self-action

unbounded-self-action: no loop, retry or repeated action is added.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** the failures in the red checks of that night, and the run records of the third file since 12 December (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its run on 24 December 2026; the second was reworded once and run again on the new text. Answers, with no change of direction:

- **Rule 57: Judgment Within Floors (first; why exactly these numbers):** true, they are three times the old ones and not measured. A start that takes longer still fails the test.
- **Rule 24: Distrust Temporary Success (first; several similar corrections in one night):** true. What they have in common is that programs start slowly on a busy test machine. That is not repaired here.
- **Side-Effects Review Gate (first; a hang is noticed later):** true, and the times are named in the review record.
- **No Deferrals (second; the failed job start has no owner):** the author, Echo's session for small failures, takes it: when the next one names its reason, that session looks at it.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: Two tests give a slow start more time

### Three questions

1. **Harm removed, and how often:** two test files failed in one red check of main on 24 December 2026 at 01:24 PT, and no fault in the product was found. telegram-reply-end-to-end used up the 30 seconds of its first case; codex-session-lifecycle-reliability used up a wait of 15 seconds.
2. **Smallest change:** larger numbers in the places that ran out: 90 instead of 30 seconds for the cases of the first file, 45 instead of 15 for two waits of the second (written as 15 and 5, which the shared helper multiplies by three).
3. **Left out on purpose:** the other waits of the second file, which have 24 seconds already or did not run out; agent-worktree-reaper-generated-files, which failed in another check for a reason not known yet; and the script and the session code under test.

### What is known and what is inferred

- Known: the first case of telegram-reply-end-to-end ended with "Test timed out in 30000ms"; it runs one shell script that starts python several times.
- Known: codex-session-lifecycle-reliability ended with "waitFor timed out after 15000ms (asked 5000ms, load scale 3)", in its first case.
- Not known: which of the two waits of that case with this limit ran out, so both get more time. One waits for the start of a stand-in program in tmux, the other for the delivery to be counted.
- Not known: which command was slow.

### What changes

- `tests/integration/telegram-reply-end-to-end.test.ts`: the limit of its four cases, all of which run the same script.
- `tests/e2e/codex-session-lifecycle-reliability.test.ts`: two waits in the first case.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A script or a session that needs longer than the new limits still fails the test, as it should.

### 3. Level-of-abstraction fit

The numbers stand where the test waits; the shared helper already stretches the second kind.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

None. The two files share nothing.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: a helper that exists, in the files that failed.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every failure in the two red checks of the night of 24 December on one machine, each compared with the last change of its test file on main
- **Found:** four corrections of the same night for other files of this kind
- **Differs:** none of them touches these two files.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: A test says why a job was not started

### Three questions

1. **Harm removed, and how often:** a red check of main whose cause cannot be named. On 23 December 2026 at 23:53 PT job-launch-lifecycle failed with "expected undefined to be 'claude-code'" and nothing more. One check, one case.
2. **Smallest change:** the assertion that failed prints the error field of the same row.
3. **Left out on purpose:** any repair of the failed start itself: its cause is not known, and this change does not claim to remove it.

### What is known and what is inferred

- Known: the run row was there, but without a framework.
- Inferred from the code: the scheduler writes such a row when a job is not started (`recordSpawnError`), and puts the reason into its `error` field. A started job always gets its framework from the session.
- Not known: the reason of that day; the test did not print it and the folder of the run is gone.

### What changes

- `tests/e2e/job-launch-lifecycle.test.ts`: one assertion gets a message, with one line of comment.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None new. The assertion passes and fails exactly as before.

### 3. Level-of-abstraction fit

The test already holds the row; the reason stands in it.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

None.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: the message of an assertion that exists.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the run records of this file since 12 December and its changes on main
- **Found:** the change of 23 December that gives this test room for its own job, after another failure of the same file
- **Differs:** that failure was a missing row; here the row was there and its reason was not shown.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
