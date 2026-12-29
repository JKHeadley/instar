# Side-Effects Review — Group: a start waits ten seconds for GitHub, and lost answers delay nothing

**Version / slug:** `group-short-start-and-lost-answers`

**Change class:** correction — corrects: observed: on 22, 23 and 28 December 2026 the run of the main branch at GitHub ended before its first test because the host of the test model refused the download, and it was reported as a red main; and on 28 December 2026 the server stood still for 128 seconds an hour while the full check of main ran beside it, and for 41 seconds an hour without it; and on 29 December 2026 a start took three and a half minutes because GitHub gave no list; and a missed reply from a running check could delay its finished result by a minute; five of 402 results came more than fifteen seconds late. S2203 changes no behaviour, only the order of steps — surface: the notice about the state of main, pages and messages on the machine that also runs the test line, when GitHub does not answer, a restart of the agent no longer takes minutes, the asking for the result of a check on another computer, and the order of the first steps in a full test run

1. **Harm, one per member:** (1) A full run on the fast test computer first builds the program and then runs its rule checks. No test may begin before both have ended, and until now they ran one after the other. (2) The run of main at GitHub fetches a small test model before its first test. When the host of that model refuses, no test runs, and the notice still said that main is red. People looked for a broken test where none had run. (3) The machine that serves the pages also runs the full check of main, for more than half an hour at a time. By day somebody waits in front of those pages. (4) After a restart the server answered nobody for three and a half minutes, because GitHub gave no list of open changes and it then asked about 499 changes one by one before it began to serve. (5) When one reply of a computer that runs a check got lost, a finished result waited for the next question, one minute later.
2. **Smallest change:** (1) The first build step still runs alone. Then the rest of the build and the checks run side by side, eight checks at a time, and the one check that reads something the build makes runs last. LIVE: on with the installation. (2) The step that fetches the model writes one fixed line when the host refused it. A part of the run that failed with exactly this line and nothing else is named "not tested: test model download refused". LIVE: on with the installation. (3) Between 07:00 and 23:00 a waiting full check takes the next complete answer of the hourly run at GitHub about the commit it first waited with, or a newer one, instead of running here. LIVE: on with the installation, wherever the setting mainCheckByClock is already true. (4) A start waits at most ten seconds for GitHub, then the server serves. The test line alone waits on, does nothing until the list is there, and says why each question failed. LIVE: on with the installation. (5) When a computer said that a check is running and the next reply is missing or comes from the wrong slot, it is asked once more after about five seconds. A finished result goes through the usual checks. LIVE: the existing setting for checks on another computer decides where it runs.
3. **Left out:** (1) No check goes and none becomes shorter, and what counts as red stays the same. (2) Nothing is tried again and nothing is let through. How the model is kept, so that the host is asked less often, is a separate change. (3) At night nothing changes, and the daily check of this machine stays. No test run before a landing becomes smaller. (4) The start does not yet move behind the first answer to people. No new setting, no new route and no new stored file. (5) The extra question never starts another run. Changes on hold, waiting, paired, stacked and trial checks are left out, and so are computers that rest after repeated failures.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The rule checks of a full run start beside the build, not behind it | group-short-start-and-lost-answers.md | upgrades/side-effects/short-start-and-lost-answers.eli16.md |
| A refused model download is reported as not tested, not as a red main | group-short-start-and-lost-answers.md | upgrades/side-effects/short-start-and-lost-answers.eli16.md |
| By day the full check of main is left to GitHub | group-short-start-and-lost-answers.md | upgrades/side-effects/short-start-and-lost-answers.eli16.md |
| A start waits ten seconds for GitHub, not minutes | group-short-start-and-lost-answers.md | upgrades/side-effects/short-start-and-lost-answers.eli16.md |
| A finished check is picked up sooner after a missed reply | group-short-start-and-lost-answers.md | upgrades/side-effects/short-start-and-lost-answers.eli16.md |

In `src/localVerify/LocalVerifyService.ts` S2267 hands the parts that never began on to the notice; S2284 lets the waiting check of main take the answer of GitHub by day; S2359 ends the wait of a start after ten seconds; S2083 asks once more after a missed reply. Their places lie apart from each other. In `tests/unit/localVerify/peerVerifier.test.ts` S2284 and S2083 each bring their own cases; none is removed. In `src/localVerify/hostMain.ts` S2267 recognises a part that never began and words the notice; S2284 adds the hours of the day and when a run ended. In `src/localVerify/serviceSeams.ts` S2267 reads the message of a note as well; S2284 reads the time at which a run ended; S2359 says why the list of open changes could not be read. In `tests/unit/localVerify/LocalVerifyService.test.ts` each brings its own cases; none is removed. In `tests/unit/localVerify/serviceSeams-listOpenPrs.test.ts` each brings its own checks of what is read from GitHub; none is removed. S2284 stands on S2267 and S2359 on S2284; S2083 touches other lines, and S2203 touches none of these files. The joined run tests all five together, with all tests of the test line. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all five concern the test line and the computer it shares with the apps. Four change how it waits for an answer that it did not make itself: a start no longer waits minutes for GitHub, by day the check of main is taken from there, a run without a single test is never read as an answer, and a lost reply is asked for again. The fifth lets a full run begin its tests sooner, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S2284 needs S2267: without it a run that never began its tests would only count as red, and nobody could tell that it is no answer. While a start still waits for GitHub, none of the others acts, because the line does nothing until its records are read back.
- **Which setting removes it?** For the order of the first steps a revert does. For the notice a revert does. The setting mainCheckByClock, where it is already true. For the start a revert does. For the missed reply a revert does.

## Side-effects questions

1. **Over-block:** If the list of build steps or checks changes, the old order comes back by itself until somebody has read the new list. None for the notice. Nothing new is refused. A real fault in main can be seen later than today, by the time until the next run at GitHub ends: up to about an hour and a half. The run before each landing is unchanged. While GitHub gives no list, nothing is tested or merged, although some of it might be possible without one. If the extra question is missed too, the next regular question still comes a minute after the first miss.
2. **Under-block:** The seconds were measured on the fast test computer only; other computers can gain less. A refusal in other words than the ones known stays red, as today. Without a complete answer for two hours this machine runs the check itself, once. A partial, older, cancelled or unreadable run is no answer. A list that is complete in form but old at the side of GitHub is believed, as before. How much time is gained is not measured yet, because the late results of the past do not say which reply was missing. The next 100 runs are looked at.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is touched. None is touched; no workflow gets a new right. None is touched. GitHub is only read. For the start no permission changes. None is touched; the same attempt is read from the same computer. See docs/signal-vs-authority.md.
5. **Interactions:** S2284 needs S2267: without it a run that never began its tests would only count as red, and nobody could tell that it is no answer. While a start still waits for GitHub, none of the others acts, because the line does nothing until its records are read back. If the build and a check both fail, the build is named first and the check is kept with its name and output. Not tested is never green. Whatever waits for a proof of main goes on waiting, exactly as with a red run. A red main stops the line exactly as before. A check that is ordered because of a suspicion starts here at once. Tests that need a Mac are skipped at GitHub; every landing still runs them on a Mac. Until its records are completely read back, the test line starts, stops, records and approves nothing, and its saved queue stays as it is. A second miss counts as no new failure, extends no time limit and cannot end the attempt.
6. **External surfaces:** None; The notice about main says "Not tested: test model download refused" where it said that main is red; None for the check of main; GitHub is only read, as before; The list of open changes is asked for again every 30 seconds, never one by one; after ten minutes the session that looks after the test line is told once; None but one line in the log for each missed reply, without the name or address of a computer.
7. **Multi-machine posture:** Each computer of the test line decides by the reviewed lists; other computers keep their order until they are updated. The computer that watches the run of main writes the notice, as before. Only the computer that leads the test line decides about checks of main; when the lead moves, the new one follows the same rule. Each computer reads its own records at its own start; only the one that leads sends the notice. The computer that leads the test line asks; the other one only answers.
8. **Rollback cost:** revert the commit, or one member's files. The checks run behind the build again; no stored data depends on it. A refused download is reported as a red main again; nothing is stored. The full check runs beside the server by day again; nothing is stored. Nothing stored has a new form for the start. A lost reply costs a minute again; nothing is stored.

## Framework generality

No engine takes part in a test run. The notice is the same for every engine. The check is the same for every engine. The start is the same for every engine. The asking is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The order of the first steps, joined with main, on 28 and 29 December 2026: with the old order put back on purpose exactly five of 288 cases fail. With the change all cases that ran in five runs over 333 files pass; 32 are skipped there. Whole runs on the fast test computer became about 15 seconds shorter.
- The notice, joined with main, on 28 December 2026: without the change exactly the three planned cases of 735 fail. With it the own list of 236 files and the 204 other files of the test line are green on Linux; 3 cases of the first and 27 of the second are skipped there. Of the files that need a Mac, 13 with 268 cases ran on a Mac and none failed.
- The check of main, joined with main, on 28 December 2026: without the change exactly the twenty planned cases of 1,250 fail. With it the own list of 237 files and the 203 other files of the test line are green on Linux; 30 cases are skipped there, most of them because they need a Mac. Of the files that need a Mac, 14 with 303 cases ran on a Mac and none failed; the rest run in the joined run before landing.
- The start: on the old code 13 of the 833 cases in the five nearest files fail, each of them new or in need of the new behaviour; with the change all 833 pass. All 299 test files that name the test line ran on Linux, 9,009 cases, none failed; 27 cases there need a Mac, 22 of them pass on one, and five are left out on every machine by their own condition.
- The missed reply, joined with main: on 28 December 2026, without the repair but with the new tests, exactly the two planned cases of 524 fail. With it, on 29 December 2026, all 8948 cases of the 298 named files pass on a Mac; five more are switched off in main itself.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part. No page changes for this part. No page changes for the start; the status of the test line says when it still waits. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop: each check runs once. No new loop: the same single notice with other words. No new loop: fewer checks start by themselves, and the one after two hours of silence is the check of today, once. One question every 30 seconds while GitHub gives no list; it ends with the answer or with the server. One extra question for each missed reply after a running answer; it is used up before it is sent, and the time limit of the run is not extended.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** Some checks already ran side by side, but only behind the build. No new reader is built; the existing one learns one more answer. The answer of GitHub was only told until now, and never stood in for a check here. The list of open changes was already asked for in one question; the single questions behind it are gone. The question existed already; only its next time after a miss is new.

## Constitution check

Checked for each change by 29 December 2026 (one run for the order of the first steps; one run for the notice; one run for the check of main; one run for the start; one run for the missed reply), every run completed; every point is answered in the member's record: One completed run for the order of the first steps on 28 December 2026 with three findings; all are answered in its record, One completed run for the notice on 28 December 2026 with five remarks; all are answered in its record, One completed run for the check of main on 28 December 2026 with seven remarks; two changed the code, each with a case, and all are answered in its record, One completed run for the start on 29 December 2026 with six findings; each is answered in its record, One completed run for the missed reply with two remarks; both are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The rule checks run beside the build

### What this change holds

Harm. A full run on the fast test computer first builds the program (about 9 seconds) and then runs its rule checks (16 to 20 seconds). No test may begin before both have ended. Every run pays that, about a hundred a day, and on 28 December 2026 three runs had grown past ten minutes.
Smallest change. The first build step still runs alone, because it writes a source file that checks read. Then the rest of the build and the checks run side by side, eight checks at a time. The one check that reads something the later build steps make runs last and alone.
Left out. No check goes, none becomes shorter, and what counts as red stays the same. If the list of build steps or of checks is ever changed, the old order comes back by itself until somebody has looked at the new list.

### Decision points

One, by a fixed comparison: the checks run beside the build only if both lists have the reviewed fingerprint; otherwise the old order.

### Over-block and under-block

Over-reach: a check that reads something the build makes would read it too early; every check of the list was read for that, and the one that does runs last. A new check or build step cannot slip in, because it changes the fingerprint. What the fingerprint does not see is an existing check whose own script is changed so that it reads something the build makes; it would then find an old or missing file and end red, or judge the copy from the source tree. The same limit has held for the checks that already run side by side. Under-reach: after such a change the runs are as long as before until somebody renews the fingerprint; the log of each run says whether the checks ran beside the build.

### Failure modes

A check fails while the build still runs: no further check starts, the build ends, then the run is red with the name of the check. The build fails: the run is red with the build named first. Both fail: the build is named. In each case everything that was started has ended before the work folder is cleared.

### Self-action

None added.

### Class-Closure Declaration

`unbounded-self-action`: guard, at most eight checks at a time and everything ended before the folder is cleared (tests/unit/localVerify/orchestrator.test.ts).

### Signal vs authority

No judgement: two fingerprints are compared.

### Multi-machine posture

machine-local BY DESIGN: each test computer orders the steps of its own run.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back; the checks run behind the build again. No stored data depends on it.

### Seen before

- **Searched:** the run's program, the build steps and all rule checks for files that the build writes.
- **Found:** the checks already ran four at a time behind the build, held by a fingerprint of their list. One check reads a copy of the standards that the build makes.
- **Differs:** nothing new beside it; the same runner starts earlier, with eight at a time, and the build list has a fingerprint of its own.

### Constitutional review

One run on 28 December 2026: three findings, each answered.
- **Judgment Within Floors** (why eight at a time): until now four ran at a time, behind the build. Beside the build the first test has not begun, so the machine's 18 cores are free; with eight, the build and all checks end after 12.5 to 12.8 seconds on the fast test computer, and the longest step alone takes about 11 of them. A ninth place could therefore gain next to nothing. The number is one place in the code and changes only the order, never a result.
- **Verify the State, Not Its Symbol** (an existing check whose own script changes could read an old build file): true, and the paper says so under over-reach. The same limit has held for the checks that already run side by side. The work folder is made new for every run, so there is no build file of an earlier run to be read by mistake: such a check finds nothing or a half-written file. All 57 checks were read for this, by the builder and by the reader of the code; the one that reads what the build makes runs last.
- **107, Each Gate Has Its Own Bar** (both fail, only the build is named): the run's reason names one step, as before, and before this change a failed build meant that the checks never ran at all. Now the failed check is kept as well, with its name and output, among the run's evidence of failed steps.

### Second-pass review

**simplestRobustRoute** Outcome: a full run waits less before its first test. Failure prevented: every run pays for checks that could have run already. Simpler route: start all checks at once with the build; it fails because the first build step writes a file they read. Guard: the cases about order, number at a time and red results.

**Reviewer:** Ladder Operations, who did not write it, read the whole change on 28 December 2026: CODE PASS on 092d7eca, laid on d80cb9f1. Both command lists are bound to their measured sum, so a new command falls back to the serial order. Both halves end before a failure reaches the clean-up. A failed build is named before a failed check. All 57 checks were gone through for reads of what the build makes: they skip dist, and what they read in src/data is source. One condition: at least 5 seconds saved in the middle of fair pairs; measured are 15.6. Since that reading one comment was added to one line of the changed test file; the program itself is the same.

## Member: A refused model download is reported as not tested

### Three questions

1. **Harm removed, and how often:** the run of main at GitHub fetches a small test model before its first test. When the host of that model refuses, no test runs, and the notice still says that main is red. On 28 December 2026 this happened in run 52406402351: people looked for a broken test where none had run.
2. **Smallest change:** the step that fetches the model writes one fixed line when the host refused it. A part of the run that failed with exactly this line and nothing else is named "not tested: test model download refused".
3. **Left out on purpose:** nothing is tried again and nothing is let through. How the model is kept, so that the host is asked less often, is a separate change.

### What is known and what is inferred

- Known: only a refusal by the host with an answer of 429 or 5xx counts. A download that ends without an answer stays red, as today.
- Known: a run with more failed parts than are read in detail counts the unread ones as failed, not as untested.
- Known: after a run that was not tested, the next good run says that main is green again, although it had not been red.

### What changes

- `tests/setup/real-embedding-model.globalSetup.ts`: when the host refused the model, the step writes one fixed error line, only at GitHub.
- `src/localVerify/serviceSeams.ts`: the reader of the run's notes also takes their message.
- `src/localVerify/hostMain.ts`: a failed part whose only notes are this line and the general end of the process counts as not tested; the notice says so in its own words.
- `src/localVerify/LocalVerifyService.ts`: hands this on to the notice.
- Three existing test files: new cases, none removed.

### 1. Over-block

Nothing new is refused.

### 2. Under-block

A refusal in other words than the ones known stays "red", as today.

### 3. Level-of-abstraction fit

In the reader that already decides what the notice about main says.

### 4. Signal vs authority compliance

No permission is touched; no workflow gets a new right.

### 4b. Judgment-point check

None. One fixed line and the absence of any other error decide.

### 5. Interactions

"Not tested" is never green. Whatever waits for a proof of main goes on waiting, exactly as with a red run. If one part was refused the model and another has a failed test, the notice says main is red and names the refused part in a second sentence.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set. on with the installation.

### 6c. Delight the user

Nobody looks for a broken test that never ran.

### Self-action
none new: the same single notice, with other words.

### Simplest robust route
simplestRobustRoute: Required outcome: the notice names what happened. Failure prevented: a red main reported although no test had begun. Guard: cases with the notes of a real refused run in their real form, and cases beside it with one more error, which must stay red.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local. Reason: the machine that watches the run of main writes the notice, as before.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the readers of the run of main and every place that prints a refused download
- **Found:** one reader and one notice
- **Differs:** no new reader is built; the existing one learns one more answer

### Constitution check

One run on 28 December 2026 checked this text against every rule and had five remarks. The title of the note is a fixed text that only our own step writes, and only after the host refused the file; that it is written then is covered by a case of its own, and every other note keeps the part among the failures. One hundred notes are read for each part; GitHub allows ten errors in one step, and the refusal ends that step before a test begins, so none is cut off. A part beyond the number read in detail stays a failure: that is the careful side and named above. The cases use invented notes; that they have the form of the real ones was read by hand against the refused run named above, by the author and by a reader. The words "green again" after a run that was not tested are a known flaw, named above; nothing is decided by them.

### Second-pass review

**Reviewer:** Scaling the Test Line and Ladder Operations (both non-authors) read the whole difference on 28 December 2026 before the seal. CODE PASS by both, given once more after the title of the note was tied to a case instead of being loaded from the program.

## Member: By day the full check of main is left to GitHub

### Three questions

1. **Harm removed, and how often:** the machine that serves the pages also runs the full check of main, for more than half an hour at a time. Measured on 28 December 2026 between 06:12 and 16:51: with that check the server stood still for 128 seconds an hour, without it for 41. By day somebody waits in front of those pages.
2. **Smallest change:** GitHub already runs every test file on main about once an hour. Between 07:00 and 23:00 a waiting full check takes GitHub's next complete answer about the commit it first waited with, or a newer one, instead of running here.
3. **Left out on purpose:** at night nothing changes, and the daily check of this machine stays. No test run before a landing becomes smaller. A few red files are not sent to another machine to be asked again; that way does not exist yet.

### What is known and what is inferred

- Known: tests that run only on a Mac are skipped at GitHub. Every landing still runs them on a Mac on its own. When two landings go side by side and no run saw both together, these tests are first seen together in the check at night. They are the tests for: the remote desktop (its host, capture, displays, setup, locked screen and mesh), the watchdogs that start and restart the server, the macOS start service and its log, the keychain readers, the private worktree dependencies with the sandbox for feedback runs, and single cases on the local network access, the platform probe, the crash log and the wedge check.
- Known: a green run at GitHub does not renew this machine's own baseline. So after five landings credited since its last own full run, no further one is credited until the check at night. That adds no work: under this setting a landing without credit starts no check of its own either.
- Known: when a red run names test files, those files are asked here first, about a minute's work. They are asked on the newest main, not on the commit GitHub tested, because the next landing goes onto the newest one.
- Known: a red run at GitHub that names a flaky test costs that minute each time.
- Known: landings that come while GitHub's run is under way are not part of its answer. They are left to the next one and to the check at night, as every landing on a healthy main is already today.
- Known: after a restart of the server the last answer is read anew from GitHub, within minutes.

### What changes

- `src/localVerify/LocalVerifyService.ts`: by day a waiting full check starts on no machine; it is answered by GitHub's run, or starts here after two hours of silence.
- `src/localVerify/hostMain.ts`: the hours, and when a run ended.
- `src/localVerify/serviceSeams.ts`: reads that time as well.
- `src/data/awareness/local-verify-main-check-by-clock.md`: the agents' note says the new rule.
- Three existing test files: new cases, none removed.

### 1. Over-block

A real fault in main can be seen later than today, by the time until GitHub's next run ends: up to about an hour and a half. The run before each landing is unchanged and catches the fault of a single landing.

### 2. Under-block

Without a complete answer from anywhere for two hours, this machine runs the check itself, once. The two hours begin when the check is queued, and a newer landing does not begin them anew. A run that could not begin its tests, a run of an older commit, a cancelled run, a run without an end time and an unreadable answer are no answers.

### 3. Level-of-abstraction fit

In the queue that decides whether a full check of main starts, beside the rule that already leaves a landing's check to the clock.

### 4. Signal vs authority compliance

No permission is touched. GitHub is only read, as before.

### 4b. Judgment-point check

None. The hour, the commit order and the outcome decide.

### 5. Interactions

A red main stops the line exactly as before, until a run that ended after the check was queued is green. A check ordered because of a suspicion starts here at once, and no older green answers it. A red without a test file's name, for example a build, makes main doubtful, and this machine confirms it at once. A red with file names changes nothing until the files have failed here too; then the full check starts here at once. A refused download is "not tested" and never green. A green taken from GitHub never answers a later red of GitHub's.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set. on with the installation, wherever the setting mainCheckByClock is already true.

### 6c. Delight the user

By day the apps answer more evenly, because the longest test no longer runs beside them.

### Self-action
none new: fewer checks start by themselves. The one that starts after two hours of silence is today's check, once.

### Simplest robust route
simplestRobustRoute: Required outcome: by day no full check of main runs beside the server while GitHub answers. Failure prevented: a silence, an old answer or an untested run read as green. Guard: cases for this commit, a newer and an older one, a partial and an unreadable run, "not tested", two hours of silence, landings that keep coming, a run without an end time, both edges of the day, a red main that stays closed, and a machine that takes the lead.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local. Reason: only the machine that leads the test line decides about checks of main; when the lead moves, the new one follows the same rule.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every place that queues a check of main, the reader of GitHub's own runs, and the open changes to the same file
- **Found:** since an earlier change the reader looks at GitHub's runs every few minutes and asks this machine about red files; the clock already keeps a landing from starting a check of its own
- **Differs:** until now GitHub's answer was only told, and never stood in for a check here

### Constitution check

The constitution check has run once, on 28 December 2026 at 17:49: 113 rules, seven remarks. Two changed the code, each with a case.
- An older green without an end time could have counted as new: repaired. A run whose end is not known is no answer now.
- Answers about older commits could have put the check off until the night: repaired. The check keeps the commit it first waited with, and the two hours run from then, also when newer landings take its place.
- The hours and the two hours of silence: a choice, not a measured edge. By day somebody uses the pages, and GitHub answers about once an hour, so two hours are two missed answers. A check that is ordered because of a suspicion starts at once, at any hour.
- The limit of five credited landings and the other limits of the daily check: not touched here.
- Tests that run only on a Mac: named under what is known. Every landing runs them on its own; two landings side by side are seen by them at night, by this machine's own check, which stays.
- A red file that passes here: the notice about it goes out as before and names the files, so a fault that shows only at GitHub is still seen. Only the line is not stopped by it.
- Switching the rule off by hand after a real failure: not needed. A failed check makes main red, and the line stops by itself.

### Second-pass review

**Reviewer:** Studio Turns and Claude Builder Four (non-authors) read the whole difference twice on 28 December 2026 before the seal. They read the changes made after that as well. They found two harms: a test that fails only at GitHub would have closed the line, and an older green would have answered a suspicion. Both are repaired, each with a case. CODE PASS by both, by Claude Builder Four with one more line: a green taken from GitHub is no answer of this machine to a later red there. It is in, with its case.
 After that two cases were sharpened, with no line of the program touched; Claude Builder Four read them and the pass holds.

## Member: A start waits ten seconds for GitHub, not minutes

### What this change holds

Harm. After a restart the server answered nobody for three and a half minutes, because GitHub gave no list of open changes and it then asked about 499 changes one by one before it began to serve.
Smallest change. The start waits at most ten seconds for GitHub, then the server serves; the test line alone waits on, does nothing until the list is there, and says why each question failed.
Left out. The start does not yet move behind the first answer to people; no new setting, no new route, no new stored file.

### Decision points

One. **May the test line act yet?** No, until its records and its queue are completely read back. Before this change that was true because the server served nobody until then; now a flag holds it. Every entry that could act asks it: the regular round, the start of a run, the collecting of results, new requests, the operator's controls, and the program that writes marks at GitHub.

### Over-block and under-block

Over-reach: while GitHub gives no list, nothing is tested or merged, although some of it might be possible without one. That is wanted: on an old list a closed change could be tested, or an open one dropped. Under-reach: a list that is complete in form but old at GitHub's side is believed, as before.

### Failure modes

The list fails: asked at once a second time, then every 30 seconds; the server serves. The question never ends: the call has its own limit of 30 seconds. Reading back fails for another reason after the ten seconds: the line stays off until the next start, the saved queue stays as it is, and the operating session is told. Before, a reading back that broke half-way wrote the half it had, and the changes behind it were gone; now only a complete one is written, also when the server is stopped afterwards. While the start still waits, a repeat that waits for its turn is not offered, so it loses none of its tries. The server is stopped while it still waits: the saved queue is not written, so the next start finds it whole. A machine that only tests for another one judges nothing, so after two failures it goes on and treats every change as "unknown", which keeps the record.

### Self-action

`one question every 30 seconds, one notice`: the list is asked for by one loop that ends with the server; the notice is sent once per start.

### Class-Closure Declaration

`unbounded-startup-wait`: guard, a start with a GitHub that fails and one with a GitHub that never answers both return within the limit (tests/unit/localVerify/LocalVerifyService.test.ts).

### Signal vs authority

No judgement is added. The flag is a fact about this process: read back or not.

### Multi-machine posture

Each machine reads its own records at its own start. Only the machine that leads sends the notice. A machine that tests for others serves on.

### Team posture

No permission, no route and no text for a person is added. The status answer has one new field that says the start still waits for GitHub.

### Rollback cost

Take the commit back. Nothing stored has a new form.

### Seen before

- **Searched:** the start of the test line, everything that reads its records at a start, and the earlier repair of a slow start.
- **Found:** the earlier repair replaced one question per change by one list, and kept the single questions for the case that the list fails.
- **Differs:** that case is the one that happened. The single questions are gone wherever a list can be asked for, and the wait has a limit whatever the reason.

### Constitutional review

One run on 29 December 2026 over the whole text and the change: six findings, each answered.
- **No Unbounded Loops** (asked every 30 seconds without end): one small question each time, ended with the server, and told once after ten minutes. A longer pause would only keep the line standing longer after GitHub is back.
- **Judgment Within Floors** (why ten seconds, 30 seconds, two tries, ten minutes): a list that comes needs one or two seconds, so ten hold every healthy start; the other figures are limits that already stand in the same file. None of them decides anything about a change; they only say how long people wait.
- **Boundaries Come From Governance** (nothing at all is tested until the list is there): the queue and the holds are read back in the same step. A request taken before would be written into a half-read queue. That is the harm this change must not bring.
- **Verify the State, Not Its Symbol** (the status says "waits for GitHub" also when reading back failed later): the line stands still in both cases, and the notice to the operating session names the true reason.
- **Accepted Intake Must Drain** and **Self-Heal Before Notify** (a failed reading back waits for the next start): the queue lies whole on disk, and the next start takes it up. Reading the same file again at once would fail the same way, so a session is told, which can look.

### Second-pass review

**simplestRobustRoute** Outcome: a start takes at most ten seconds longer when GitHub gives no answer, not minutes. Failure prevented: a server that is away for minutes because GitHub is. Simpler route: only a time limit on the single questions; it fails because the line would then work with half a list. Guard: the cases for a failing and a silent GitHub.

**Reviewer:** Read whole by a session that did not write it. It found one fault that was there before (a reading back that breaks half-way wrote half of the saved queue). The first repair was not enough: the stop that follows such a break still wrote the half, and the case for it showed that. Now a broken reading back keeps every write away until the next start, a stop included; there is one case for a break after the server is up and one for a break before.

### Evidence

- Final text, the five nearest files: 833 cases, all green. On the old code 13 of them are red, each of them a new case or one that needs the new behaviour.
- Every test file that names the test line, 299 files: 9,009 cases, none red.
- Not run there, because they need a Mac: 27 cases in three files. 22 of them are green on a Mac. The other five are left out on every machine by their own condition: two never run in an automated run, three need a Mac set aside with a switch. They test the start of a program through macOS and the kept desktop helper, which this change does not touch.
- The 33 test files that behave differently on a Mac: 1,228 cases on a Mac, none red; the only ones left out are the three with the switch.
- The first full round found two stand-ins that did not know the new question to GitHub; both know it now. The second found that the stop behind a broken reading back wrote half of the queue; it is repaired and has its own case.

## Member: A finished check is picked up after a missed reply

- **Harm:** A brief interruption after a running report could leave a finished result waiting for the next one-minute poll.
- **Smallest change:** When a machine says a check is running and the next reply is missing or comes from the wrong slot, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.
- **Left out on purpose:** The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.

### Summary of the change

When a machine says a check is running and the next reply is missing or comes from the wrong slot, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.

### Decision-point inventory

- When a machine says a check is running and the next reply is missing or comes from the wrong slot, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.
- If the extra read also misses, the next regular poll still waits until one minute after the first miss.

### 1. Over-block

If the extra read also misses, the next regular poll still waits until one minute after the first miss.

### 2. Under-block

The extra read still checks the attempt and result through the existing verification path.

### 3. Level-of-abstraction fit

Simplest sound route: When a machine says a check is running and the next reply is missing or comes from the wrong slot, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.

### Framework generality

The coordinator uses its existing peer client on every session engine.

### 4. Signal and authority

The coordinator reads the same attempt from the same peer. Existing holds and the run deadline still apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.

### 6. External surfaces

When another computer is checking a change and misses a reply, your agent can now pick up the result sooner. You do not need to change any settings.

### 7. Multi-machine posture

The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

When a machine says a check is running and the next reply is missing or comes from the wrong slot, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run. The clock tests check a late success, two misses, the original deadline after an explicit unknown reply and a hold before or after a miss. Five of 402 results previously arrived over fifteen seconds late. Those records do not show which reply was missing, so the effect on delay remains unmeasured.

### Class-Closure Declaration

`unbounded-self-action`: closure guard. Each running-to-missing transition allows one extra result read. The retry marker is consumed before the request. A second miss returns to the original polling schedule. Repeated running reports cannot extend the run deadline, and no extra read starts beyond that deadline.

### Evidence pointers

tests/unit/localVerify/peerVerifier.test.ts. The clock tests check a late success, two misses, the original deadline after an explicit unknown reply and a hold before or after a miss. Five of 402 results previously arrived over fifteen seconds late. Those records do not show which reply was missing, so the effect on delay remains unmeasured.

### Seen before

A brief interruption after a running report could leave a finished result waiting for the next one-minute poll.

### Constitution check

The review checked 113 standards and raised two concerns.

- Judgment Within Floors. The retry uses the same roughly five-second cadence as an active run. It asks for a result once without starting another run. A peer that recovers later can still wait for the next ordinary poll. Additional probes would increase load during an outage. The follow-up measurement counts results collected more than fifteen seconds after completion.
- Capacity Safety. The extra read consumes the pending retry before contacting the peer. A second miss cannot arm another retry. A later running answer can start a new cycle, but only within the original run deadline. The short polling interval limits frequency. Neither the read nor its result extends that deadline. The repeated-miss test checks the ordinary clock. The total bound across repeated cycles follows from the deadline check in the code.

### Second-pass review

**Reviewer:** Ladder Operations

**Verdict:** PASS on the code

## When a remote test result goes missing

The previous change delayed the next job by one round after a peer explicitly answered unknown past the two-minute grace period. Six integration cases caught that delay on the M5. They still require the replacement to start in the same round. The unit test for clearing the previous answer again requires immediate removal.

Only silence or an answer for another slot after a running result merits one extra read. If the peer says unknown on a regular poll, the coordinator keeps the usual one-minute interval within grace and retires the attempt immediately past grace. A failed extra read itself never advances the failure count or retires the attempt.

Five out of 402 results arrived more than 15 seconds late. The old records do not distinguish silence, slot mismatch and an explicit unknown, so the benefit remains unmeasured. Check the next 100 runs against that threshold and inspect the recorded miss kinds.

The reviewer verified the same repair and test lines on slot A. The joined run includes all 298 files that refer to local verification, including the new handoff test.

Tier 1. Runtime file: src/localVerify/LocalVerifyService.ts and src/localVerify/peer.ts. Test file: tests/unit/localVerify/peerVerifier.test.ts.

- **Harm removed.** A brief interruption after a running report could leave a finished result waiting for the next one-minute poll.
- **Smallest change.** When a machine says a check is running and the next reply is missing or comes from the wrong slot, the coordinator asks once more after about five seconds. A finished result goes through the usual verification. The extra request never starts another run.
- **Left out on purpose.** The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.
- **Over-block and under-block.** If the extra read also misses, the next regular poll still waits until one minute after the first miss.
- **Failure.** If the extra request also misses, it adds no failure, extends no period of silence and cannot end the attempt. The next regular request is due a minute after the first missed request. If a regular reply says the attempt is unknown after the two-minute grace period, the coordinator retires it in the same round.
- **Does the server wait?** If the extra request also misses, it adds no failure, extends no period of silence and cannot end the attempt. The next regular request is due a minute after the first missed request. If a regular reply says the attempt is unknown after the two-minute grace period, the coordinator retires it in the same round.
- **Layer and authority.** The coordinator reads the same attempt from the same peer. Existing holds and the run deadline still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The retry applies only to a running check within its time limit. It skips changes on hold, waiting checks, paired checks, stacked checks and trial checks, and machines whose repeated failures have paused requests. Each missed reply leaves a log entry with the attempt identifier, elapsed milliseconds, failure category and whether this was the extra request. It includes no machine name or address.
- **External surfaces.** When another computer is checking a change and misses a reply, your agent can now pick up the result sooner. You do not need to change any settings.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The existing peer verification setting still controls where the check runs.

### Seen before

A brief interruption after a running report could leave a finished result waiting for the next one-minute poll.

### Constitution check

The review checked 113 standards and raised two concerns.

- Judgment Within Floors. The retry uses the same roughly five-second cadence as an active run. It asks for a result once without starting another run. A peer that recovers later can still wait for the next ordinary poll. Additional probes would increase load during an outage. The follow-up measurement counts results collected more than fifteen seconds after completion.
- Capacity Safety. The extra read consumes the pending retry before contacting the peer. A second miss cannot arm another retry. A later running answer can start a new cycle, but only within the original run deadline. The short polling interval limits frequency. Neither the read nor its result extends that deadline. The repeated-miss test checks the ordinary clock. The total bound across repeated cycles follows from the deadline check in the code.

### Framework generality

The coordinator uses its existing peer client on every session engine.
