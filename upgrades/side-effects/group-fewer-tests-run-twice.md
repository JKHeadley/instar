# Side-Effects Review — Group: fewer tests run twice

**Version / slug:** `group-fewer-tests-run-twice`

**Change class:** correction — corrects: observed: on 25 December 2026 one stuck start of the file helper used up the whole budget of 300 seconds of a test in a full run, the fourth stuck helper since 15 December; on 25 December 2026 the test of the quality page needed a second try because the computer had set its clock back by 80 ms; on 25 December 2026, reading the merged second lane (#5182) before its first use, two tests written for it fail on main: after the setting is removed during a run, the green lands in the middle of the other run, and the first machine starts nothing; on 25 December 2026 at 07:46:31 the merge watcher answered busy while it was landing #5193 itself, and the next test run (#5194) started on the main before that landing — surface: the test of portable jobs and the test of the quality page and a run of the second machine that is still going when it is turned off and the answer of the merge watcher to the test line

1. **Harm, one per member:** (1) On 25 December 2026 one start of the python file helper got stuck in a full run. The case used up its budget of 300 seconds and needed a second try. It was the fourth stuck helper since 15 December. (2) On 25 December 2026 the test of the quality page needed a second try in a full run, over a change that does not touch it: the computer had set its clock back by 80 ms, so a measurement seemed to lie in the future. (3) The second lane is switched off before every installation and when the Studio is short of memory. If the second machine was still testing then, its green landed in the middle of the first machine's run, which can cost that run, and the first machine could stand still until the second had finished. Not seen live, because the lane has not been used yet; two tests show it on main. (4) Every ten minutes the merge watcher lands green changes in its own round. When the test line offered the same change in those seconds, it was told busy or absent instead of landed, and began the next test on a main that was already old. Seen 17 times since 20 November 2026; in 15 the change landed within a minute.
2. **Smallest change:** (1) In the test, one start outside the restore gets 20 seconds and is made once more; the stopped start is marked in the printed list. (2) The newest measurement in the test is written one minute in the past. (3) The line remembers which change the second machine could take; such a run keeps the lane's rules to its end. (4) An offer that meets a landing waits for its end, by the wait that exists already; if the watcher landed exactly this change and head meanwhile, it answers landed.
3. **Left out:** (1) the product, which already stops a helper after 3 seconds, and the cause of the stuck helper, which is not known. (2) the page itself, which leaves out points later than the clock, and a search for other tests of this kind, because this is the first case. (3) nothing is kept on disk: after a restart that one green lands at once, as today. (4) no new time limit and no new setting; a landing by somebody else is treated as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Two stuck starts in a row still fail the test | group-fewer-tests-run-twice.md | upgrades/side-effects/fewer-tests-run-twice.eli16.md |
| The page itself does not change | group-fewer-tests-run-twice.md | upgrades/side-effects/fewer-tests-run-twice.eli16.md |
| Nothing is kept on disk | group-fewer-tests-run-twice.md | upgrades/side-effects/fewer-tests-run-twice.eli16.md |
| Nothing lands that would not have landed before | group-fewer-tests-run-twice.md | upgrades/side-effects/fewer-tests-run-twice.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each removes one reason why a test has to run a second time, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A start in that test that really needs more than 20 seconds is stopped and made again; the slowest in the trials took about a tenth of a second. A change that ran on the second machine for another reason, but that the lane could take, also waits for the gap and lands a few minutes later.
2. **Under-block:** A step back of more than a minute would still fail the test; that would be a fault of the machine somebody should see. A restart during such a run forgets the memory; the check at landing still allows only one untested combination on main. In the seconds between a green result and the decision of the line, the round can still land that green without comparing its base, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** a second test computer that is turned off during a test ends it in an orderly way; some changes are tested once instead of twice.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

No member looks at the program a session runs in; the test line and its watcher treat every change alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The stuck helper: joined with main all 42 cases in 7 files pass, none skipped. With one start stuck on purpose the case passes after about 22 seconds; with two in a row it fails after 40.
- The clock: joined with main all 21 unit cases and the one integration case in 6 files pass, none skipped. With the clock set back by 80 ms and by 5 seconds the old test fails and the new one passes.
- The second lane: without the repair 1132 of 1134 cases of the two test files pass and exactly the two planned fail; with it all 4268 cases of the 185 named files pass (4032 unit, 143 integration, 93 end to end), none skipped.
- The answer of the watcher: with the repair all 5651 cases of the 209 named files pass (5354 unit, 200 integration, 97 end to end), none skipped. Four versions with one part taken away fail exactly the planned cases: 2, 1, 1 and 1. A meeting on the real line is not proven yet; the log shows it at the next one.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

Changes reach the user sooner when fewer tests run twice.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the test of portable jobs, one for the test of the quality page, one for the second lane, two for the merge watcher.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A stuck file helper no longer costs a test five minutes

### Three questions

1. **Harm removed, and how often:** on 25 December 2026, 07:46 PT, one start of the python file helper got stuck in a full run. The case used up its whole budget of 300 seconds and needed a second try; its file took 302 seconds. It is the fourth stuck helper since 15 December. A second try also keeps the finished run from being counted for main.
2. **Smallest change:** outside the restore, one start gets 20 seconds and is made once more. The stopped start is marked in the printed launch list. Two test files; the second gets one sentence of advice for people who write tests.
3. **Left out on purpose:** the product: it already stops a helper after 3 seconds, undoes a failed install and repeats a failed restore. Also left out: a search for why the helper gets stuck. The mark in the list will show at the next case which kind of start it was.

### What is known and what is inferred

- Known: the failure came from the first install in the case, at the first write of a file, and not from the restore.
- Known: the short limit of 24 December holds only during the restore, so here one start could use the whole budget.
- Known: the failure was called up on purpose with a helper that hangs. With the fourth start stuck, the new test passes after 21 seconds; the old one, with its budget cut to 45 seconds for the trial, uses it up and fails with the text of the run.
- Known: with two stuck starts in a row the new test fails after 40 seconds, so a helper that always hangs is still found.
- Known: a normal run makes 16 starts of 28 to 101 ms in the trials on one computer.
- Not known: why the helper gets stuck.

### What changes

- `tests/unit/job-portable-bundle.test.ts`: the stand-in for the program start limits a start to 20 seconds outside the restore, makes it once more when it was stopped, and marks the stopped one in the launch list. The cap of 32 starts counts both.
- `tests/unit/test-fixed-wait-ratchet.test.ts`: the advisory text also says that a program the test has just written gets at least 20 seconds, or a stand-in macOS already knows. The rule and its numbers stay as they are.

### 1. Over-block

A start that really needs more than 20 seconds is stopped once and made again; two such starts in a row fail the case. The slowest start in the trials took about a tenth of a second.

### 2. Under-block

A helper that gets stuck now and then no longer makes the case fail. That is why each stopped start is printed, also when the case passes.

### 3. Level-of-abstraction fit

In the test, because the product already protects itself.

### 4. Signal vs authority compliance

No authority: tests only. The advisory reports and never fails.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

How the repeat is counted: each start, also a stopped one, is one entry in the launch list and counts toward the cap of 32. There is one repeat for each start and no third try: when the repeat gets stuck too, its timeout goes to the product like any other, the install fails, and the test is red. The short limit of the restore stays as it is and is not repeated here, because there the product itself repeats. If a stopped start had already written its file, the repeat finds the same content and the case can fail; it does not hide that.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: one stuck helper does not cost five minutes and a second try, and a helper that always hangs is still found. A longer budget was the wider way and is out, because a stuck helper uses up any budget. Failure prevented: a full run with a second try over a change that has nothing to do with it. Guard: two stuck starts in a row fail the case, tried on purpose.

### 7. Multi-machine posture
machine-local BY DESIGN: Tests only. They run inside one process on the machine that runs the tests and remove their folders at the end, so there is nothing to share.

### Team posture
Who may see or act stays as it is: only test files change, no list, page or right is touched.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the records of the line for earlier failures of this file, its history on main, and the notes of the session that repaired it on 24 December
- **Found:** three stuck starts on 15 and 19 December, all in the restore, and the repair of 24 December for that step
- **Differs:** this extends that repair to the steps before and after the restore; nothing is replaced.

### Constitution check

25 December 2026, 07:51 PT: one run on this text, completed, 112 standards, one point: the limit of 20 seconds and the single repeat are fixed numbers without evidence, and a start that really needs longer could be stopped. Answer: the numbers are the patience of a test and not a rule of the program. The evidence: the starts in the trials took 28 to 101 ms, so 20 seconds are about two hundred times the slowest; the stuck start of 25 December had not answered after almost 300 seconds. One repeat is enough to get past a single stuck start, and a second one would hide a helper that hangs again and again. After the run only this paragraph, the reviewer line, the sentence on how a repeat is counted and the numbers of the test runs were changed.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Verdict: PASS on 2026-12-25. Read the whole change. The repeat happens once, only for a start stopped by the time limit, outside the restore and in the full-size case; it counts toward the cap of 32 starts, and the stopped start is listed on green too. A real refusal of the helper is not repeated.

## Member: A test of the quality page survives a clock set back

### Three questions

1. **Harm removed, and how often:** on 25 December 2026, 07:55 PT, the test of the quality page needed a second try in a full run, over a change that does not touch it. First miss of this file in the records of the line. A second try also keeps the finished run from being counted for main.
2. **Smallest change:** the newest measurement in the test is written one minute in the past. One line and its comment in one test file.
3. **Left out on purpose:** the page itself: it leaves out points later than the clock, and after a small step back a point is missing there for a fraction of a second. Also left out: a search for other tests of this kind, because this is the first case.

### What is known and what is inferred

- Known: the test computer set its clock back by 80 ms at 07:53:31 on 25 December 2026; its own time log says so, and the failed run was under way.
- Known: the page leaves out points that lie later than the clock.
- Known: the failure text counts 22 left-out properties. Of the cases tried, that number appears only when the second measurement of the off-goal item is missing.
- Known: the failure was called up on purpose. With the clock set back by 80 ms, and by 5 seconds, the old test fails and the new one passes.
- Inferred: that the step fell between the writing of the point and the reading of the page. The log of the run does not show the minute of the single case.

### What changes

- `tests/integration/maturation-quality-glance-route.test.ts`: the test takes the time of one minute ago as its present. All its other times hang on that one, so they move with it.
- What the case expects stays word for word.

### 1. Over-block

Nothing new is refused.

### 2. Under-block

A step back of more than a minute would still make the test fail.

### 3. Level-of-abstraction fit

In the test, because only there a point is written and read within the same few milliseconds.

### 4. Signal vs authority compliance

No authority: a test only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

None. The page reads the last 90 days; a minute changes nothing there.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a small step of the clock does not make this test fail, and a page that loses a point still does. Letting the page show points from the future was the wider way and is out, because it would show wrong times. Failure prevented: a full run with a second try over a change that has nothing to do with it. Guard: the test still asks for both points, with their values and the difference.

### 7. Multi-machine posture
machine-local BY DESIGN: A test only. It runs inside one process on the machine that runs the tests and removes its folder at the end, so there is nothing to share.

### Team posture
Who may see or act stays as it is: only a test file changes, no list, page or right is touched.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the records of the line for earlier failures of this file, its history on main, and the code that builds the page
- **Found:** no earlier failure; the page compares each point with the clock
- **Differs:** nothing is replaced.

### Constitution check

25 December 2026, 07:58 PT: one run on this text, completed, 112 standards, one point: the one minute is a fixed number without evidence, and a step back of more than a minute would still fail the test. Answer: the minute is no tolerance in the program; it only says how old the example measurement in the test is. The evidence: the measured step was 80 ms, so a minute is 750 times as much, and it is far inside the 6 and 12 hours the test works with. A step of more than a minute would be a fault of the machine that somebody should see. After the run only this paragraph and the numbers of the test runs were changed.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Verdict: PASS on 2026-12-25. Read the whole test. All times hang on the one line that moves, so their distances stay as they were, and one minute is far inside the 6 and 12 hours. The trial with the clock set back by 80 ms and by 5 seconds, where the old test fails and the new one passes, is the proof.

## Member: Turning off the second test computer costs no other run

### What this change holds

Harm. The second lane is switched off before every installation, soon every two hours, and at once when the Studio is short of memory. If a run of the second machine is still going then, its green lands in the middle of the first machine's run, which can cost that run (about 9.5 minutes); and if the first machine ends first, it starts nothing until the second has finished, up to 24 minutes. Not seen live, because the lane has not been used yet; both are shown by a test that fails on main.
Smallest change. The line remembers which change the second machine could take. Such a run keeps the lane's rules to its end.
Left out. Nothing is kept on disk: after a restart that one green lands at once, as today.

### Decision points

Two are changed, only for a run that the second lane could take: whether its green waits for the gap, and whether the preferred peer may start beside it. Both now also hold after the setting is removed. Without the setting ever set, nothing is remembered and both decide as before.

### Over-block and under-block

A change that the second machine could take but that ran there for another reason also waits for the gap; it then lands a few minutes later, no more. The preferred peer still never starts beside a run that the second lane did not take.

### Failure modes

A restart forgets the memory: the green then lands at once, as before this change, and the check at landing still allows only one untested combination on main. An older head of the same change is not matched, because the head and the machine are both compared.

### Self-action

None new. One entry per change in memory, overwritten by the next head of the same change.

### Class-Closure Declaration

`unbounded-self-action`: n/a. No repeated or new action; a run already handed out ends by the same rules.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: only the coordinator hands out runs and lands them. An update replaces the whole installed package.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the second lane (#5182), its spec, the open pull requests for this file, and the lists of the other sessions.
- **Found:** the second lane already keeps a green that waits when the setting is removed. Another change waiting for its landing touches the same file in another place; both join without conflict.
- **Differs:** the same now holds for a run that is not finished yet.

### Constitutional review

One run, 112 standards, one possible finding; no change needed.

- **Rule 2: Self-Hosting (the memory is forgotten on a restart):** no decision that is still needed is lost for good. While the setting stands, the machine named in it decides, not the memory. The memory matters only when the setting is removed during a run and the program also restarts before that run ends. Then its green lands at once, as it does today, and the check at landing still reads the real file lists, allows one untested combination on main at a time and otherwise has the change tested again. The cost is at most one more test run, and the spec says so. A new head of the same change replaces the old one on purpose: the old head can no longer land.

### Second-pass review

**simplestRobustRoute** Outcome: the switch can be turned off at any moment without losing a run. Failure prevented: a landing in the middle of the other run, and an idle first machine. The other route, a rule for people to switch off only at the right moment, holds until somebody forgets it, and a stop for low memory cannot wait. Cost: one small memory in the running program. Guard: one case for each of the two.

**Reviewer:** Ladder Operations, who did not write this change, read the whole diff on 25 December 2026. In a first version it found that the preferred peer would stand still after the setting is removed; that is repaired here and has its own case. The preferred peer goes on only beside a run that the second lane was given, never while a pair is active, and a line that never had a second lane takes no new path. Verdict: pass.

## Member: The test line learns at once that a change has landed

### What this change holds

Harm. Every 10 minutes the merge watcher lands green changes by its own round. If that happens while the test line offers the same change, the line gets a wrong answer: "busy", and it starts the next run while the landing still goes on; or, after waiting, "absent" instead of "landed", and it does not know that main moved. The next run then tests a main that is already old. One such green may still land; the next one is tested again in full. Seen 17 times since 20 November, five of them since the evening of 24 December; in 15 the change landed within a minute. #4779 was tested twice for it on 19 December.
Smallest change. An offer that meets a landing waits for its end, by the wait that exists already. If the watcher landed exactly this change and head during the offer, it answers "landed".
Left out. No new time limit and no new setting; a landing by somebody else is treated as before. In the seconds between a green result and the line's own decision, the watcher's round can still land that green without comparing its base; that is as before. Once the line has asked for a new run, the old green no longer counts.

### Decision points

One is changed: what the watcher answers to a hand-off when its own round lands the same change at that moment. Which changes land, and under which conditions, is decided as before.

### Over-block and under-block

A change is called landed only if this process confirmed the merge of exactly this pull request and head. A refused or unconfirmed merge keeps its answer. Another head of the same pull request is not matched, and neither is a landing from before the hand-off: a hold placed later is still reported as a hold.

### Failure modes

The wait for the running attempt has its existing time limit; after it the answer is a timeout, as before. The second look happens once. After a restart nothing is remembered, and the answer is the one of today.

### Self-action

None new. No additional merge attempt; at most one more read of the pull request per hand-off.

### Class-Closure Declaration

`unbounded-self-action`: n/a. At most one second look per hand-off, behind an attempt that already has a time limit.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: only the machine that lands changes runs the watcher, and the line that asks runs in the same process. An update replaces the whole installed package.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the open pull requests for this file, the history of the busy answer, and the lists of the other sessions.
- **Found:** a hand-off that arrives during an attempt already waits for it. A later offer after 45 seconds exists for the busy answer; it comes after the next run has started.
- **Differs:** the wait now also covers an attempt that begins during the reads of the hand-off, and the answer names the landing.

### Constitutional review

One run, 112 standards, two possible findings; no change needed. Since the run the change was narrowed: only a landing during the hand-off counts.

- **An Instar Agent Is Always a Multi-Machine Entity:** the concrete reason is that there is only one landing process. The watcher acts only on the machine that holds the lease, and the test line that asks it runs in the same process. The remembered landing answers a question that is being asked there at that moment. If the lease moves meanwhile, the new holder reads main and the pull request fresh; it needs no copy.
- **Judgment Within Floors (one second look):** the second look does not repeat a failed read. It starts by waiting for the attempt in progress, and that wait has its own existing limit. Only one attempt can run at a time. If another attempt should still get in between, the answer is "busy" as today, and the line offers the change again after 45 seconds, 4 minutes and 6 minutes, as before. So nothing is lost by stopping after one.

### Second-pass review

**simplestRobustRoute** Outcome: the next run starts on the main that holds the landing. Failure prevented: a full second run of a green change. The other route, a fixed pause before each start while an untested combination is open, costs time in every such gap and guesses the length. Cost: one remembered pull request and head. Guard: one case for the attempt that begins during the reads, one for the wait with the same head, one for another head; an existing case shows that a landing from before does not count.

**Reviewer:** Ladder Operations, who did not write this change, read it completely on 25 December 2026, the final version with every path of a hand-off: the second look comes only for a hand-off that met a running attempt, waits by the existing limit and reads afresh; landed is said only for exactly this pull request and head, confirmed during this hand-off, so a later hold is told as a hold; nothing lands twice. Verdict: pass.
