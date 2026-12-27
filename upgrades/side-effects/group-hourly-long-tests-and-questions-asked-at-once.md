# Side-Effects Review — Group: main runs its long tests once an hour, and the merge step asks its questions together

**Version / slug:** `group-hourly-long-tests-and-questions-asked-at-once`

**Change class:** correction — corrects: observed: on 26 December 2026 main started its long tests at the code host after every landing, 98 of 120 runs in a day were cancelled unfinished, and they held half of the machines there nearly all day; measured on 27 December 2026, the test machine waited about 26 seconds between a green result and the next change, about 10 of them in questions asked one after the other — surface: the workflow of the main branch and the merge step of the test line

1. **Harm, one per member:** (1) After every landing the code host ran the long tests of main once more. Changes land every few minutes and one round takes most of an hour, so nearly every round was stopped by the next landing: on 26 December 2026 98 of 120 runs were cancelled and 21 gave an answer. Meanwhile other checks waited for the same machines. (2) After a green result the merge program puts 28 questions to the code host and to our own server, one after the other, some of them three times. The next change waits meanwhile.
2. **Smallest change:** (1) The nine long jobs move into a workflow of their own. A small first job starts them once an hour if something has landed, at once after a red run when main has a newer landing, never twice for the same commit, and by hand at any time. The server asks for these runs by name after the next installation. (2) When the test line hands a change over, the questions that do not depend on each other are asked at the same time, each once. A change no other change hangs on skips the check that belongs only to moving those others.
3. **Left out:** (1) No test is removed, the short checks stay with every landing, and our own test machine decides about landings as before. (2) No question that decides is dropped. The last check of the change, of main and of its health is asked anew right before the merge, as before. By hand the program works as it did.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A run with nothing to test ends as cancelled, never as passed | group-hourly-long-tests-and-questions-asked-at-once.md | upgrades/side-effects/hourly-long-tests-and-questions-asked-at-once.eli16.md |
| The last check right before the merge always asks anew | group-hourly-long-tests-and-questions-asked-at-once.md | upgrades/side-effects/hourly-long-tests-and-questions-asked-at-once.eli16.md |

The second member stands on the first. Both change scripts/safe-merge.mjs: the first says there which workflow holds the required jobs, the second how the questions are asked. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was measured in use, and the second is built on the code of the first. One test run serves both. The second can be undone alone, the first only together with it.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; the first decides when main is tested at the code host, the second how the merge step asks its questions.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A fault that shows only at the code host is seen up to an hour later than before, and several landings may then be the cause; the page of the run lists them. An early question that gets no answer within 15 seconds is asked again by the check that needs it; on a slow connection that can cost up to 30 seconds more.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The run at the code host reports on main and blocks no landing; every check of the merge step stays. See docs/signal-vs-authority.md.
5. **Interactions:** the first decides when main is tested at the code host, the second how the merge step asks its questions; no question about main is dropped. Between the landing and the next installation the server still asks the old workflow, which then holds only the short checks; a green answer there proves no long tests. Right before the merge all early answers are thrown away, and the change, main and its health are asked anew.
6. **External surfaces:** One new workflow at the code host; No new message or setting.
7. **Multi-machine posture:** the workflow runs at the code host by design; the server that leads the test line reads its result and starts the merge step, as before.
8. **Rollback cost:** revert the commit. The next landing runs the long tests as before, and the merge step asks one question after the other. Nothing is stored.

## Framework generality

Both changes are in our own test and merge programs. They are the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

## Self-action

unbounded-self-action: The workflow at the code host asks after each landing and every half hour whether the long tests are due. It starts them at most once an hour, or after a red run when main has a newer landing; one run at a time, and it may cancel only itself. The merge step repeats no question more often than before.

## Tests

- The hourly run: damaged on purpose in two places, 38 of 40 cases pass and exactly the two planned ones fail; undamaged, joined with main, all 98 listed files pass over two machines (2715 cases in 88 files on Linux, 1430 cases in 16 files on macOS).
- The questions asked together: with the questions asked one after the other again, 15 of 16 cases pass and exactly the planned one fails; undamaged, joined with main, all 1,671 cases of the 68 listed files pass.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

A started run of the long tests ends with an answer much more often, other checks wait less for the same machines, and the next change starts a little sooner after a landing.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: guard. The hourly run is held by tests/unit/main-tests-due.test.ts: the hour, the red run and the same commit. The workflow at the code host asks after each landing and every half hour whether the long tests are due. It starts them at most once an hour, or after a red run when main has a newer landing; one run at a time, and it may cancel only itself. An early question without an answer is asked once more by the check that needs it.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: three possible points for the hourly run, all answered in the record, three possible points for the questions asked together, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Main runs its long tests once an hour

### What this change holds

Harm. The code host gives us 20 machines at once. On 26 December main asked for ten of them after each of 120 landings and releases: 11,359 machine minutes, 98 runs cancelled, 21 results. Other checks waited for those machines, and a test run on them for pull requests has no room.
Smallest change. The nine long jobs move into a workflow of their own. A small first job starts them once an hour if something has landed, at once after a red run when main has a newer landing, never twice for the same commit, and by hand at any time.
Left out. No test is removed, and the short checks stay with every landing.

### Decision points

One: whether the long tests start. It is decided by the newest finished run of the same workflow and the landings since. The list of required jobs in scripts/safe-merge.mjs names the same thirteen jobs and now says which file has them.

### Over-block and under-block

A fault that shows only at the code host is seen up to an hour later than before. In exchange a started run is no longer stopped by the next landing.

### Failure modes

If the code host cannot be read, the first job is red and says so; the next landing or the clock asks again. If a run with nothing to do cannot be cancelled, it ends red, never green.

### Self-action

The workflow asks after each landing and every half hour. It starts tests at most once an hour, or after a red run when main has a newer landing. One run at a time, each job with a limit; it may cancel only itself.

### Class-Closure Declaration

`unbounded-self-action`: guard, tests/unit/main-tests-due.test.ts holds the hour, the red run and the same commit.

### Signal vs authority

Unchanged. The run reports on main and blocks no landing; the required status stays instar/local-verify.

### Multi-machine posture

machine-local BY DESIGN: the workflow runs at the code host. The server that coordinates the test line reads its result, as before.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back. The next landing runs the long tests as before.

### Seen before

- **Searched:** all readers of the result of main: the server, the merge program, the installation chain and the daily report.
- **Found:** the server asked only for runs started by a landing, in the file that no longer holds the tests. That question would have taken a run without tests for a green main.
- **Differs:** it now asks the new file, however its run was started.

### Constitutional review

One run on 27 December 2026, 113 standards, three possible findings, each answered:

- **An hour between two starts is a fixed number, also when machines are free.** True. A run takes most of an hour, so a shorter distance would mean two runs side by side, and that is the harm being removed: ten of 20 machines held all day. After a red run nobody waits for the hour, and anyone can start a run by hand. Our own test machine has tested every landing before.
- **The same commit is not tested again after a red caused by the machine.** True, and on purpose: a red that repeats itself in a circle would hold the machines and answer nothing new. The next landing starts a run at once, and a start by hand is always possible. Our server meanwhile runs the files that were red on our own machine.
- **"Every started run ends with an answer" is more than the test shows.** True. The change ends the stopping of a run by the next landing, which was the cause in 98 of 120 cases. A job can still fail for other reasons, and the run is then red.

### Second-pass review

**simplestRobustRoute** Outcome: a full answer about main every hour, and free machines in between. Failure prevented: runs that are stopped before they answer. Simpler routes: only a clock would test when nothing has landed and would let a red main wait an hour; a limit inside the old workflow would leave runs without tests that end green. Guard: a test for every answer of the first job.

**Reviewer:** Ladder Operations, who did not write it, read the whole change on 27 December 2026: CODE PASS, carried over to the version on today's main after comparing the changed lines of all 13 files by program. In the first version a run that was red only in its first job counted as tested; it was repaired and read again.

## Member: The merge step asks its independent questions at the same time

### What this change holds

Harm. After a green result our merge program puts 28 questions to the code host and to our own server before and after the merge, one after the other, some of them three times. The next change waits meanwhile.
Smallest change. When the merge line hands a change over, the questions that do not depend on each other are asked at the same time, each once. A change no other change hangs on skips the check that belongs only to moving those others.
Left out. No question that decides is dropped. The last check of the change, of main and of its health is asked anew right before the merge, as before. By hand the program works as it did.

### Decision points

None is new. Every existing refusal is kept: same checks, same order. Only where an answer comes from changes, and no early answer is used once the change has been admitted.

### Over-block and under-block

If something changes between the early answer and its check, a few seconds apart, the check sees the older answer. The change itself and main are asked again right before the merge; a stop mark set in between is seen there too.

### Failure modes

A question that fails or takes longer than 15 seconds is not kept; the check asks it again itself, with its own retries. If the changes that hang on this one cannot be counted, the full way of today is taken. On a slow connection the opening can take up to 30 seconds more.

### Self-action

None. The program runs once per hand-off, as before.

### Class-Closure Declaration

`unbounded-self-action`: n/a, the same questions are asked at another time and no action is added.

### Signal vs authority

Unchanged. The program still refuses for the same reasons and with the same words.

### Multi-machine posture

machine-local BY DESIGN: the machine that leads the merge line runs this program. Nothing is stored between two runs.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the history of scripts/safe-merge.mjs since November and the measurement of the change-over.
- **Found:** the retries for single reads and the last check right before the merge; both stay.
- **Differs:** the answers are kept only inside one run and thrown away before the merge.

### Constitutional review

One run on 27 December 2026, 113 standards, three possible findings, each answered:

- **A check may rely on an older answer, also on whether other changes hang on this one.** For the opening checks the answer is a few seconds old, as it already is today between the first question and the last. Whether other changes hang on this one is not taken from there: all early answers are thrown away before, and it is asked anew. So are the change itself, main and its health, right before the merge.
- **The fixed limit of 15 seconds for an early question.** It loses nothing: the check then asks the question itself, with today's retries and no new limit. A limit that adapts would be more machinery for a rare case. The cost, up to 30 seconds more on a slow connection, is stated, and the first ten hand-overs are compared.
- **Who sees and acts on the merge information.** Unchanged: the same program on the same machine with the same sign-in, and the same lines in its log.

### Second-pass review

**simplestRobustRoute** Outcome: the next change starts sooner. Failure prevented: a merge on an old answer. Simpler route: asking only some questions twice instead of three times saves under two seconds. Guard: tests with a stand-in code host ask that the change and main are read anew right before the merge.

**Reviewer:** No Security Stalls, who did not write it, read the whole change on 27 December 2026: CODE PASS, carried over to the version on the sealed S1705 after comparing the changed lines of its three files. Asked for and kept: the paper says that a slow connection can cost up to 30 seconds more, and Ladder Operations compares the first ten hand-overs with ten before.
