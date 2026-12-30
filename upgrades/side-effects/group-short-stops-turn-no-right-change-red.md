# Side-Effects Review — Group: tests outlast a short stop of the computer, and every Grok review is counted

**Version / slug:** `group-short-stops-turn-no-right-change-red`

**Change class:** correction — corrects: observed: on 30 December 2026 the computer that tests finished changes stood still for about two seconds, and a full run failed although the change was right; the daily count of Grok reviews lost runs when its lock was busy for more than two seconds, and a review started although its slot had been refused; two tests hand texts above 64 KB to a program through a pipe, the way that made another test stand still now and then on a Mac — surface: the shared setup of the tests and the daily limit of the Grok reviewer and two tests of the project

1. **Harm, one per member:** (1) About 280 test files wait for something with a helper of the test tool that gives up after one second, and after a stop of the computer it does so without looking again. A right change was sent back for that on 30 December 2026. (2) The daily limit of the Grok reviewer rests on a count in a file. A writer that did not get the lock of that file within two seconds wrote without it and wiped out what others had counted. A full test run turned red for this on a computer that stood still for a moment. (3) Another test that hands over a long text through a pipe stood still now and then on a Mac and held up finished changes. Two more tests do the same. They have not been seen to fail, but one of them has no time limit of its own, so a stop there would hold the whole run.
2. **Smallest change:** (1) The shared test setup gives every wait that names no limit of its own the limit of our shared waiting helper: fifteen seconds in a full run, always below the limit of the test itself, and eight seconds in the short run before a push. LIVE: with the landing, for the tests only. (2) Recording a run and giving a slot back wait up to ten seconds for the lock instead of two, and the wait sleeps, so the server goes on answering. A new review that does not get the lock within two seconds is refused, as the program always meant to. LIVE: with the installation. (3) Both tests write the text to a file in their own throwaway folder and give the program the open file. Texts, expected answers and time limits stay the same. LIVE: with the landing, for the tests only.
3. **Left out:** (1) Waits that name their own limit keep it. The cause of the stops is looked for on its own. There is no automatic second try, because it would hide faults that are real. (2) The size of the daily limit, the form of the file, and the rule that a run is written without the lock when even ten seconds are not enough stay as they are. (3) The programs that are tested, a longer time limit and a second try. Shorter texts in other tests stay as they are, because a short text never stood still in the measurement.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Waits in tests outlast a short stop of the computer | group-short-stops-turn-no-right-change-red.md | upgrades/side-effects/short-stops-turn-no-right-change-red.eli16.md |
| Every Grok review is counted, also on a slow computer | group-short-stops-turn-no-right-change-red.md | upgrades/side-effects/short-stops-turn-no-right-change-red.eli16.md |
| Two more tests read their long text from a file | group-short-stops-turn-no-right-change-red.md | upgrades/side-effects/short-stops-turn-no-right-change-red.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each removes a way in which a short stop or a long text turns a right change red, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the waits a revert does. For the Grok count a revert does. For the long texts a revert does.

## Side-effects questions

1. **Over-block:** A test that is really broken fails some seconds later than before. A new review is refused when the lock stays busy for two seconds; the reason names it. None is known; the same texts reach the same programs.
2. **Under-block:** A stop that lasts longer than the new limit still turns a test red. When the lock is busy for more than ten seconds, a run is still written without it. Other tests with short texts through a pipe are not changed.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The waits decide nothing outside a test. The count refuses a review only at the daily limit or without a free place, as it was meant to. The two tests decide nothing outside a test run. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The new cases of the Grok count set the clock themselves, so the longer wait does not change them. The count is a file of its own that neither of the two test changes touches. The two files are changed by no other member.
6. **External surfaces:** None; tests only; A Grok review without a free place gives a reason and does not start; None; tests only.
7. **Multi-machine posture:** The waits run on the computer that tests. The count is a file of one computer, and the daily limit holds for each computer by itself, as before. The two tests run on the computer that tests.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the waits give up after one second again. After a revert the file of the count keeps its form and its place. After a revert both tests use the pipe again.

## Framework generality

The waits belong to the test tool and know no agent program. The count concerns only the Grok reviewer; reviews by other models are not touched. The two tests start programs of the project and know no agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- All 295 test files that wait this way pass with the change on a Mac. The new case fails without the change, on its own assertion, and passes with it.
- The own list of 54 files passes joined with the main line; one case is skipped because it needs a live Claude. With a wait of two seconds for recording two of the new cases fail, and with the refusal unread one fails, each on its assertion.
- The two tests were never seen red, so no failing run was planned. All 81 cases of both files pass joined with the main line. With the neighbouring test 7 of 4,995 starts through a pipe never ended, and none of 4,419 with a file.

## 6b. Operator-surface quality

No page for the waits. No page for the Grok count. No page for the long texts.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added; the tries for the lock of the Grok count end after ten seconds at most. The waits get a longer limit and no repeat. The tries for the lock end after two or ten seconds and one last try. The two tests get no loop and no second try.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Waits in tests outlast a short stop of the computer: 2026-12-09 #4476 "the shared test waitFor deadline scales with one load setting"; 2026-12-26 #5372 "Tests with a very short time limit no longer fail when the computer pauses them"; 2026-12-27 #5456 "A test of the health page waits for more than two samples".
  - Every Grok review is counted, also on a slow computer: Earlier landed changes: none near. Words searched: grok, lock, computer, sleeps, ten, slow, seconds, six.
  - Two more tests read their long text from a file: 2026-12-27 #5523 "A test hands git a large input as a file"; 2026-12-23 #5028 "Two tests no longer fail on the length of the release texts and on a slow start"; 2026-12-24 #5067 "The watchdog progress test waits until its pipe has a reader".
- **Differs:** The shared waiting helper had this limit already; the waits of the test tool now have it too. The lock and the count were there; recording now waits longer for it, and a refused place is respected. A first test was repaired this way before; these are the two others with long texts.

## Constitution check

Checked for each change by 30 December 2026 (one check for the waits; one check for the Grok count; one check for the long texts), every run completed; every point is answered in the member's record: One completed check for the waits with two remarks, both answered in its record, One completed check for the Grok count with six remarks, all answered in its record, One completed check for the long texts without a remark.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Waits in tests outlast a short stop of the computer

### Three questions

1. **Harm removed, and how often:** on 30 December 2026 the computer that tests finished changes stood still for about two seconds, and a full run failed although the change was right. The test waited for an answer with vi.waitFor. The test tool gives up such a wait after one second, and after a stop it does so without looking again. The same wait stands in about 280 test files.
2. **Smallest change:** the shared test setup gives every wait that names no limit of its own the limit our shared waiting helper already has: fifteen seconds in a full run (five seconds times the load setting of the tests), always below the limit of the test itself; eight seconds in the short run before a push. Nothing is changed in the tests that wait.
3. **Left out on purpose:** waits that name their own limit, which keep it, and the cause of the stops, which is being looked for on its own. An automatic second try of failed tests would hide faults that are real.

### What is known and what is inferred

- A wait for something that never comes true fails later than before: after fifteen seconds in a full run instead of one. Only a failing test pays for that.
- A stop that is longer than the new limit still fails the test.

### What changes

- `tests/vitest-setup.ts`: `vi.waitFor` and `vi.waitUntil` without a limit, and `expect.poll`, take the limit of the shared waiting helper.
- `tests/unit/test-load-scale.test.ts`: two cases, one with a program that really stands still for a moment.
- `tests/helpers/fixedDeadlineCount.ts`: its description says where the default comes from.

### 1. Over-block

None. A condition that comes true ends the wait at once, as before.

### 2. Under-block

A test that is right only because an answer comes within one second would now pass a slower answer. Whoever wants to test speed names a limit, and that limit stays.

### 3. Level-of-abstraction fit

In the shared setup of all tests, the one place every test file loads.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The setup runs before each test file, so files that use a held clock keep their clock. The limit is worked out when the wait starts.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a test that is right stays green when the computer stands still for two or three seconds. A limit written into each test is out: every new test would have the old one again. Failure prevented: a finished change is sent back and a full run repeated for a stop that has nothing to do with it. Guard: the case in which the program really stands still.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** earlier repairs of waits in tests, and the runs of the last weeks
- **Found:** single tests got a longer limit one after the other, and the shared waiting helper was stretched with load; the wait that belongs to the test tool was left out
- **Differs:** this gives every such wait the limit of the shared helper in one place, instead of test by test.

### Constitution check

One run of the check was completed on 30 December 2026 at 06:19 against all 113 standards. It made two remarks. Nothing was changed for them.
(1) Five seconds may still be too short for a longer stop; a limit worked out from the time the test has left would fit better. ANSWER: it is worked out that way already. Five seconds is the smallest value: it is multiplied by the load setting of the tests, three unless set otherwise, and kept below the limit of the running test. In a full run that makes fifteen seconds. It is the rule the shared waiting helper has followed for weeks; a second rule beside it would be one more thing to know.
(2) The case for named limits measures both waits together, so each could run longer than its 100 milliseconds unnoticed. ANSWER: the fault this case guards against is a named limit that gets stretched too. With the setting of that case a stretched limit would last five seconds for each of the two, so the case turns red. Differences below that are left to the test tool, whose own code measures the limit.

### Second-pass review

**Reviewer:** Scaling the Test Line (non-author), PASS on 30 December 2026 for the code, with one condition for the runs: ten more test files that wait through two helper files. The reader read every call of the three waits with a program and compared the setup with the source of the test tool. A named limit is handed on untouched, as a number or by name. A condition that never comes true still fails; where a test has a limit of its own below the new one, it ends as a time-out of the test and is red as well. No older case expects such a wait to fail. The setting for expect.poll is read at each call, and a value that is already set wins.

## Member: Every Grok review is counted, also on a slow computer

### Three questions

1. **Harm removed, and how often:** the daily limit of the Grok reviewer rests on a count in a file. Whoever writes there takes a lock first. A writer that did not get the lock within two seconds wrote without it and wiped out what others had counted. Measured with six runs that end together: with the lock held for 0.9 seconds all six were counted, with 2.6 seconds two, three, six and two of six. A full test run turned red for this on a computer that stood still for a moment.
2. **Smallest change:** recording a run, and giving a slot back, wait up to ten seconds for the lock instead of two. The wait sleeps, so the server goes on answering. A new review that does not get the lock within two seconds is refused, as the program always meant to.
3. **Left out on purpose:** the size of the daily limit; the form of the file; the rule that a run is written without the lock when even ten seconds are not enough; the two seconds of a new review.

### What is known and what is inferred

- If the lock stays busy for more than ten seconds, the run is written without it, as before. That can still wipe out a count, but a finished run is never thrown away.
- Whoever ends the program within these ten seconds loses the count of that one run. Before, the program could not be ended in an orderly way during the wait.
- If the folder cannot be written at all, a review ends up to eight seconds later than before, and then reports the fault as before.

### What changes

- `src/core/crossModelReviewer.ts`: the lock takes the time it may wait as a value, sleeps between two tries, and tries once more when the time is already over, for example because the computer stood still. The function that starts a review now reads the answer "no lock" and returns a refused review with the reason `budget-lock-busy`.
- Tests: four new cases with a clock that belongs to the test. The case with six real programs gives its own long limit, so a slow computer changes nothing there.

### 1. Over-block

A new review is refused when somebody else holds the lock for two seconds. An earlier review of this part measured the harm: with the lock held by somebody else, the review ran without a slot, so that others that asked at the same time could not see it. Such a review costs nothing and can be asked for again at once.

### 2. Under-block

A lock that stays busy for more than ten seconds: see the known limits.

### 3. Level-of-abstraction fit

In the lock itself and in its one caller that starts reviews.

### 4. Signal vs authority compliance

No permission is touched. See docs/signal-vs-authority.md: the refusal is the fixed daily limit, not a judgement.

### 4b. Judgment-point check

Two fixed waiting times. Two seconds for a new review are kept. Ten seconds for a finished one: its cost has already arisen, and waiting costs nobody anything, because nothing stands still meanwhile.

### 5. Interactions

The design review and the reviews of the feedback program use the same function in the server; they wait for it already and need no change. A review that waits reports ten seconds later at worst.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

The daily limit of the Grok reviewer holds, and the server keeps answering while a review waits for its turn to be counted.

### Self-action
unbounded-self-action: none. The tries end after two or ten seconds and one last try; nothing is started, sent or repeated.

### Simplest robust route
simplestRobustRoute: Required outcome: every finished review is counted once, no review runs without a slot, and nobody waits for the lock but the review itself. Failure prevented: a daily limit that does not hold on a busy computer. Ruled out: a longer wait in the old form, because it kept the whole server busy; a count without any lock; refusing to record, because a run that has already cost something must be counted. Guard: four cases with a clock of their own, and the case with real programs.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local-justification: hardware-bound-resource, because the count is a file of this computer for the programs of this computer. The daily limit counts for each computer by itself, as before.

### Team posture
Who may see and who may act: unchanged.

### 8. Rollback cost
Revert the commit. The file `grok-reviewer-budget.json` in the folder .instar of the home folder keeps its form and its place.

### Seen before

- **Searched:** the landed changes to the reviewer and its records, for "lock", "budget", "admission" and "lock-unavailable"
- **Nearest record:** docs/specs/reports/grok-build-integration-review-15.md, first point: the answer "no lock" was given and read by nobody. The record names the repair; it is not in the program
- **Found:** an earlier round had already made the function refuse without the lock
- **Differs:** here the caller reads the refusal, and recording no longer gives up after two seconds.

### Constitution check

The check completed once, on 30 December 2026 at 05:31, on the program that is handed in and on this paper. The program was not changed after this run; the paper got the sentences named below. The six remarks of that run:
(1) After ten seconds a run is still written without the lock, and ending the program during the wait loses one count. ANSWER: true, and both stand under the known limits. Writing without the lock is as before and only happens later now. Not writing at all would lose the run for certain.
(2) A new review is refused after two seconds, although the lock may open a little later. ANSWER: kept. Without a slot the review runs unseen by others; an earlier review of this part measured that. The refusal costs nothing, says its reason, and the review can be asked for again at once.
(3) The ten seconds have no proof of their own. ANSWER: true. They are five times the old limit; the longest busy lock in the measurement was 2.6 seconds. No writer holds the lock longer than one small file takes. A second place for counts that could not be written would be a new part for a case nobody has seen.
(4) The tries come every 25 milliseconds without growing pauses. ANSWER: kept. They end after two or ten seconds, only a few programs ever wait, and the wait sleeps. Before, it did not sleep at all.
(5) The case with six real programs uses a limit of its own, so it does not show that every count survives when ten seconds are not enough. ANSWER: true. It shows that the lock keeps the counts apart. What happens at the limit is shown by the cases with their own clock, and the possible loss behind it is named under the known limits.
(6) The daily limit counts for each computer by itself. ANSWER: as before, and now said plainly. One limit for all computers together would be a change of the limit and is not part of this repair.

### Second-pass review

**Reviewer:** Scaling the Test Line (non-author), PASS on 30 December 2026 for the code, without a condition. The reader followed every user of the lock and every call of the functions that reserve, record and release: all wait for the answer. With a free lock the first try runs without a pause, so the order of writing is as before. A refused review returns before anything is loaded or started and holds no slot. One remark for later: giving a slot back without the lock after ten seconds could in theory wipe a count, while a slot that is not given back frees itself after 15 minutes. The old code did the same after two seconds, and it was never seen.

## Member: Two more tests read their long text from a file

- **Harm:** a test of the command guard that hands a text above 64 KB to a program through a pipe stood still now and then on a Mac and held up finished changes. Two more tests hand over texts of 66 to 137 KB the same way. They have not been seen to fail; one of them has no time limit of its own, so a stop there would hold the whole run.
- **Smallest change:** both tests write the text to a file in their own throwaway folder and give the program the open file as its input. In the first test one small helper does it for every start, so no case had to be changed.
- **Left out on purpose:** the programs that are tested, a longer time limit and an automatic second try. Shorter texts in other tests stay as they are: in the measurement a short text never stood still.

### Summary of the change

In the first test a helper takes the input of each start, writes it to a file in a throwaway folder, opens it, starts the program and closes it again. In the second test the one long case does the same for Git.

### Decision-point inventory

None is added.

### 1. Over-block

None. No guard is touched.

### 2. Under-block

The first test no longer shows that the program can take a long text through a pipe from Node. In real use a shell hands the text over, and the cases that start the whole hook still do that.

### 3. Level-of-abstraction fit

Simplest sound route: the two tests that hand over long texts.

### Framework generality

The tests start the program that shortens a recovery text, the hook that calls it, and Git. They name no model.

### 4. Signal and authority

None is added. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

None. The test of the command guard is repaired by a change of its own.

### 6. External surfaces

None. Two test files.

### 7. Multi-machine posture

Two tests in the repository. They run the same way on every computer; the stop was seen on Macs.

### 8. Rollback cost

Revert the commit.

### Conclusion

The tests check the same as before, without the pipe on which another test was seen to stop. The measurement is no proof that they can never stop. Measured on a Mac with the test of the command guard, whose text is just above 64 KB: through a pipe 7 of 4,995 starts never ended; with the same text from a file none of 4,419, and with a short text through a pipe none of 1,603. The two tests of this change were not measured themselves and have not been seen red.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added.

### Evidence pointers

tests/unit/recovery-output-fit.test.ts and, in tests/unit/earlier-backup-notice.test.ts, the case with a long record of pushes. Measured on a Mac with the test of the command guard, whose text is just above 64 KB: through a pipe 7 of 4,995 starts never ended; with the same text from a file none of 4,419, and with a short text through a pipe none of 1,603. The two tests of this change were not measured themselves and have not been seen red.

### Seen before

- **Searched:** the tests that hand a long text to a program, and the recorded runs for the same failure.
- **Found:** these two beside the test of the command guard, which is repaired by a change of its own.
- **Differs:** no earlier change touched the way these texts are handed over.

### Constitution check

The check was completed on this record on 30 December 2026, against 113 standards. The run named no point.

**Simplest route.** The same texts from a file. A longer limit or a second try would only hide a stop.

### Second-pass review

**Reviewer:** echo-small-failures-big-delays, not the author
**Verdict:** PASS on the code, without a condition

- In the first test every start passes a text, so the helper reaches all of them. Options, environment and time limits go through unchanged. The file is closed also when the start fails, and its folder goes with the others after each case.
- In the second test the same text reaches Git, the file lies where the case looks for nothing, and an error of Git still stops the case.
- No expected answer, text or limit changed.
- The reviewer asked that the record keep saying that these two tests were not measured themselves and have not been seen red.
- The reviewer read both files and ran nothing. The runs stand below as evidence of their own.

Tier 1. Runtime file: none; no source file changes. Test file: tests/unit/recovery-output-fit.test.ts and, in tests/unit/earlier-backup-notice.test.ts, the case with a long record of pushes.

- **Harm removed.** A test of the command guard that hands a text above 64 KB to a program through a pipe stood still now and then on a Mac and held up finished changes. Two more tests hand over texts of 66 to 137 KB the same way. They have not been seen to fail; one of them has no time limit of its own, so a stop there would hold the whole run.
- **Smallest change.** Both tests write the text to a file in their own throwaway folder and give the program the open file as its input. In the first test one small helper does it for every start, so no case had to be changed.
- **Left out on purpose.** The programs that are tested, a longer time limit and an automatic second try. Shorter texts in other tests stay as they are: in the measurement a short text never stood still.
- **Over-block and under-block.** None. The tests expect exactly what they expected before.
- **Failure.** If the file cannot be written or read, the test fails at once and says so.
- **Does the server wait?** None. No server code changes.
- **Layer and authority.** None is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Two tests in the repository. They run the same way on every computer; the stop was seen on Macs.
- **External surfaces.** None. Two test files.
- **Rollback.** Revert the commit.
- LIVE: with its landing; tests run from the repository

### Seen before

- **Searched:** the tests that hand a long text to a program, and the recorded runs for the same failure.
- **Found:** these two beside the test of the command guard, which is repaired by a change of its own.
- **Differs:** no earlier change touched the way these texts are handed over.

### Constitution check

The check was completed on this record on 30 December 2026, against 113 standards. The run named no point.

**Simplest route.** The same texts from a file. A longer limit or a second try would only hide a stop.

### Framework generality

The tests start the program that shortens a recovery text, the hook that calls it, and Git. They name no model.
