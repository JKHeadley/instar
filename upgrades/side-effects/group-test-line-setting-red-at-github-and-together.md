# Side-Effects Review — Group: three changes to the test line: a setting for untested landings, a check for a red main at GitHub, and a run of main when nothing else tests two landings together

**Version / slug:** `group-test-line-setting-red-at-github-and-together`

**Change class:** correction — corrects: observed: on 25 December 2026 at 15:56 a finished green test run was refused only because one earlier landing had not been tested together with main yet, and the number was a constant that needed an installation to change; from 21 to 23 December 2026 every finished GitHub test run of main was red, 67 times in a row, and the test line neither checked the named files nor told anybody; on 26 December 2026 a change landed beside another one, and thirteen hours later no green run of main had followed — surface: the merge hand-off of Local Verify with main-health.json and the test line of main (Local Verify) and the test line of main (Local Verify)

1. **Harm, one per member:** (1) On 25 December 2026 at 15:56 a finished green test run was refused only because one earlier landing had not been tested together with main yet, and it had to run again from the start. How many such landings may stand was a constant in the code. Another number, and the way back, each needed an installation, and no other program could see which landings were still untested. (2) From 21 to 23 December 2026 every finished GitHub test run of main was red, 67 times in a row. The test line on our own machine did not read these results: it did not check the files that failed there, and it told nobody. A fault that only shows at GitHub, on another version of Node or another system, could stay on main for days. (3) A finished change may land although another one landed meanwhile, when the two share no file, and a complete run must then test both together. From 22 to 26 December 2026 that happened ten times. Each time the run of another change followed within 3 to 24 minutes, only because one was waiting. When nothing waits, nothing runs: after the last of these landings no green run of main had followed thirteen hours later. A second fault was found while reading the code: a green run of main did not take the landing off the list of untested ones, although the description of that list says it does.
2. **Smallest change:** (1) The constant becomes a setting that is read at each decision; the list the merger already keeps is written into the file others read. LIVE: on with the installation, and the number itself stays one. (2) The newest finished run is read every five minutes, and its failed test files go into the short check of single files that the test line already has. LIVE: on with the installation. (3) One more reason to start in the function that already starts the daily check of main, with the same limits. LIVE: on with the installation.
3. **Left out:** (1) The number stays one until somebody sets another. Which changes count as unrelated is decided as before, apart from one stricter rule for collecting files. The hand-off itself, the tests before a landing and the check of main are the same. (2) A red at GitHub holds nothing by itself. When main is held, how a hold ends, and the message about it are the same. The job that keeps the history of failed runs is not touched. (3) The daily check and where it runs, the way a red main is handled, and the number of landings that may be untested at once.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The number stays one until somebody sets another | group-test-line-setting-red-at-github-and-together.md | upgrades/side-effects/test-line-setting-red-at-github-and-together.eli16.md |
| A red at GitHub alone holds nothing | group-test-line-setting-red-at-github-and-together.md | upgrades/side-effects/test-line-setting-red-at-github-and-together.eli16.md |
| A green run of main now also takes a landing off the list of untested ones | group-test-line-setting-red-at-github-and-together.md | upgrades/side-effects/test-line-setting-red-at-github-and-together.eli16.md |

The second member stands on the first and the third on the second. All three add to the same service and stand in one commit. The first and the third also change the note for agents about it (src/data/awareness/local-verify-open-survivors.md). Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use or measured, and each is built on the code of the one before. One test run serves all three. They are undone from the last to the first.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the third reads the list of untested landings that the first one counts; the second is independent of both.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** Two changes that both add to the same kind of collecting file (the updater and templates, the release files, or a list over the whole code) are now tested again, also in different files. When a hand-over stops before the merger was asked, the change keeps its place on the list for up to 30 minutes and can hold back the next one for that long; this has not been seen in use. A red at GitHub holds nothing alone. The short check takes one place in the line, behind what is running, and never more than one. When nothing else would test two landings together, a complete run of main takes a machine for about half an hour, at most once for each head of main.
2. **Under-block:** Two unrelated changes can still break each other. The tests before a landing and the next complete run find that; no list of paths can. GitHub names about ten failed tests per job. A file it does not name is not checked by this; the next complete run here covers it. At most thirty files run at once, and the message names what is over that. The list of untested landings is kept by the machine that leads. After a change of that machine the daily check of main covers what the old list named.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. Which finished test may land is still decided by the same fixed rules; the installed number is the one of today, a red at GitHub alone holds nothing, and the run of main adds a test and lets nothing land earlier. See docs/signal-vs-authority.md.
5. **Interactions:** all three stand in the same service. A larger number of untested landings makes no more runs of main: there is one for each head, and it covers them all. The cleaning of the list runs beside the hand-off, and a decision under way is spoiled only by a new entry, never by one that left meanwhile. A main that is already red here, or a check of main that is running, comes first; the short check waits. The run of main waits ten minutes for the run of another change, and ten more when one stands in the line. It is kept at most twenty minutes for the machine that changes are reserved for.
6. **External surfaces:** One new setting, `monitoring.localVerify.openSurvivorsMax`, and one new field, `untestedLandings`, in main-health.json; each decision in the log names the limit and how many are waiting; Four new kinds of lines in the log of the test line, and one message to the session that runs the line for each new set of failed files; Two new kinds of lines in the log of the test line.
7. **Multi-machine posture:** only the machine that leads the test line decides, reads GitHub and writes the list. When another machine takes the lead it starts with its own list, as before, and may send the same message once more; the daily check of main covers what the old list named.
8. **Rollback cost:** revert the commit. The number alone goes back to one without a restart. Older code ignores the new fields and the one remembered line about what was told.

## Framework generality

All three changes are in the server that runs the tests. They are the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The setting and the list: without the repair, with the new tests, 715 of 727 cases of the three test files pass and exactly twelve fail.
- The check of a red at GitHub: without the repair, with the new tests, 702 of 709 cases of the two test files pass and exactly seven fail. With both changes, joined with main, all 4776 cases of the 203 named files pass (4559 unit, 122 integration, 95 end to end), none skipped.
- The run of main: without the repair, with the new tests, 477 of 484 cases of the test file pass and exactly seven fail. With all three changes, joined with main, all 4794 cases of the 204 named files pass (4577 unit, 122 integration, 95 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

A finished test is thrown away less often once the number is raised, a fault that only GitHub sees is told within minutes, and two landings are tested together soon even when nothing else waits.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The round of the test line that exists asks GitHub one question per waiting landing every 30 seconds, five at most and none once the answer is known, and one question about main every five minutes; for a new red run one more per failed test job, twenty at most. A failure makes neither of them faster. The run of main starts by itself, once for each head of main, and never beside another run of main that waits or runs. The list of untested landings is saved, and a green run empties it, so a restart finds nothing left to prove. An unreadable list starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: five possible points for the setting, all answered in the text, seven possible points for the check of a red at GitHub, all answered, and two of them changed the code, four possible points for the run of main, all answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: How many untested landings may stand on main is a setting, and everybody can read which ones they are

- **Harm:** on 25 December 2026 at 15:56 a finished green test run was refused only because one earlier landing had not been tested together with main yet, and it had to run again from the start. How many such landings may stand was a constant in the code. Another number, and the way back, each needed an installation. And no other program could see which landings were still untested.
- **Smallest change:** the constant becomes a setting that is read at each decision; the list the merger already keeps is written into the file others read.
- **Left out on purpose:** the number stays one until somebody sets another. Which changes count as unrelated because they share a file, or because one touches packages, scripts, workflows or test helpers, is decided as before. The hand-off itself, the tests before a landing and the check of main are the same.

### Summary of the change

landingApart.ts turns the constant into a checked number and adds the rule for collecting files; LocalVerifyService.ts reads the setting, keeps the list right and hands it to mainHealth.ts, which writes it; serviceSeams.ts asks GitHub what became of a change.

### Decision-point inventory

Two, both by fixed rules: may this change land beside the waiting ones, and has a waiting one settled? No text is interpreted and no model is asked.

### 1. Over-block

Two changes that both touch the updater or templates, the release files, or a list over the whole code are now tested again, also in different files. In six readable cases of the week this was one. When a hand-over stops before the merger was asked at all, for example because this machine lost its turn, the change keeps its place on the list until the longest time of a hand-over, 30 minutes, is over. With a limit of one it can hold back the next such change for that long. This is the careful side; it has not been seen in use.

### 2. Under-block

A change to such a list beside code that the list should name is not recognised by paths. The tests before a landing and the next complete run find it.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that decides about a finished run, and the one file that already tells others how main is.

### Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The cleaning runs beside the hand-off. A decision that is under way is spoiled only by a new entry, never by one that left meanwhile, so cleaning cannot cost a finished run.

### 6. External surfaces

One new setting, monitoring.localVerify.openSurvivorsMax, and one new field, untestedLandings, in main-health.json. Each decision in the log names the limit and how many are waiting.

### 7. Multi-machine posture

Only the machine that leads the test line decides and writes the list. When another machine takes the lead it starts with its own list, as before.

### 8. Rollback cost

Set the number to one, no restart. Or revert the commit; the older code ignores the new fields.

### Conclusion

The number can be changed and taken back at once, and no reader has to guess what is untested. The new checks run the real service with made-up changes: three stand at once under a limit of three, the fourth is refused, and after setting the limit back to one the next is refused at once. For each way out of the list the file is read as another program would read it. All 145 test files of tests/unit/localVerify ran green on the final code of the two changes together (S1657 and S1661). 102 of them name none of the changed files and are therefore not in the short list of this record; the complete run before the landing holds them again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One question to GitHub per waiting change at the existing 30-second round, and only while one waits; none once its commit is known and no complete run has ended since. Nothing is repeated on failure except by the next round.

### Evidence pointers

tests/unit/localVerify/landingApart.test.ts, tests/unit/localVerify/LocalVerifyService.test.ts, tests/unit/localVerify/serviceSeams-listOpenPrs.test.ts. The new checks run the real service with made-up changes: three stand at once under a limit of three, the fourth is refused, and after setting the limit back to one the next is refused at once. For each way out of the list the file is read as another program would read it. All 145 test files of tests/unit/localVerify ran green on the final code of the two changes together (S1657 and S1661). 102 of them name none of the changed files and are therefore not in the short list of this record; the complete run before the landing holds them again.

### Seen before

- **Searched:** every place that reads the limit or the saved list, every reader of main-health.json, the open pull requests and the history of the files.
- **Found:** the limit was read in one place. An entry left the list only when another change asked to land, and never when its own change was closed or refused.
- **Not a repeat:** the change of 22 December 2026 introduced the list and the limit of one. This one lets the limit be set and the list be read.
- **Honest limit:** two unrelated changes can still break each other. The tests before a landing and the next complete run find that; no list of paths can.

### Constitution check

One completed run, 113 standards, five possible points, all answered.

- **Why one to five?** One is the behaviour of today. Five is a ceiling on purpose: with every landing that waits, more changes have to be searched when main turns red. The number is raised only after a trial, by the session that runs the line, and set back at once. Zero would mean that no landing may stand untested, and a finished test would be thrown away after every other landing
- **Do paths alone throw away a finished test?** They only decide the easy side. If the paths show nothing in common, the finished test counts; if they do, or cannot be read, the change is tested again. Nothing is lost but time, and the wrong answer that would hurt, two changes that touch each other, is looked for on both sides
- **May main hold something nobody has tested together?** Already today, one landing. The setting stays at one with the installation. Each change was tested on a main that is at most those few landings old, and the next complete run tests them together
- **Does a new leading machine know the waiting landings?** Not the ones of the machine before it, as today. The record says so. A machine that has no recent complete run of its own on main has to make one before it lets finished tests count, and that run tests them
- **Is GitHub asked for ever?** One question per waiting landing at a round that exists, five landings at most, and none once the answer is known. A round that fails changes nothing

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code, every new case and the texts on 26 December 2026.

**Verdict:** PASS on the code

1. The reader followed a landing from the moment it is saved to the hand-off: nothing can take it off the list in between, because the hold is set before the question.
2. The list others read and the list the service keeps must both be written. If one cannot be written, the change does not land that way, and there is a case for it.
3. A list that cannot be read stays "unknown". Only a complete pass on the newest main starts it anew.
4. Two changes that both touch the update program or the templates are now tested again. The reader noted that this costs a repeat now and then, and that it is meant.
5. The number stays at one with the installation. It is raised only after main's own run is read every few minutes and the way back from a red main has been tried once.
6. Two test cases were repaired after the first run: one now checks that the merger was really asked, the other names the order of two commits. The reader read both; no line of the source changed.

Tier 1. Runtime file: src/localVerify/landingApart.ts, src/localVerify/LocalVerifyService.ts, src/localVerify/mainHealth.ts, src/localVerify/peerTrust.ts, src/localVerify/serviceSeams.ts, src/localVerify/localVerifyWiring.ts. Test file: tests/unit/localVerify/landingApart.test.ts, tests/unit/localVerify/LocalVerifyService.test.ts, tests/unit/localVerify/serviceSeams-listOpenPrs.test.ts.

- **Harm removed.** On 25 December 2026 at 15:56 a finished green test run was refused only because one earlier landing had not been tested together with main yet, and it had to run again from the start. How many such landings may stand was a constant in the code. Another number, and the way back, each needed an installation. And no other program could see which landings were still untested.
- **Smallest change.** The constant becomes a setting that is read at each decision; the list the merger already keeps is written into the file others read.
- **Left out on purpose.** The number stays one until somebody sets another. Which changes count as unrelated because they share a file, or because one touches packages, scripts, workflows or test helpers, is decided as before. The hand-off itself, the tests before a landing and the check of main are the same.
- **Over-block and under-block.** Over-block: two changes that add to the same kind of collecting file are tested again although they may not touch each other. Under-block: two unrelated changes can still break each other until the next complete run.
- **Failure.** A list that cannot be read is given out as unknown, and no further change lands beside another until a complete run on the newest main has passed. If one of the two files cannot be written, the change does not land that way. An answer from GitHub that cannot be read leaves the entry where it is.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the test line decides and writes the list. When another machine takes the lead it starts with its own list, as before.
- **External surfaces.** One new setting, monitoring.localVerify.openSurvivorsMax, and one new field, untestedLandings, in main-health.json. Each decision in the log names the limit and how many are waiting.
- **Rollback.** Set the number to one, no restart. Or revert the commit; the older code ignores the new fields.
- LIVE: on with the installation. The number itself stays one; Ladder Operations raises it after main is read every five minutes and the way back from a red main has been tried once.

### Seen before

- **Searched:** every place that reads the limit or the saved list, every reader of main-health.json, the open pull requests and the history of the files.
- **Found:** the limit was read in one place. An entry left the list only when another change asked to land, and never when its own change was closed or refused.
- **Not a repeat:** the change of 22 December 2026 introduced the list and the limit of one. This one lets the limit be set and the list be read.
- **Honest limit:** two unrelated changes can still break each other. The tests before a landing and the next complete run find that; no list of paths can.

### Constitution check

One completed run, 113 standards, five possible points, all answered.

- **Why one to five?** One is the behaviour of today. Five is a ceiling on purpose: with every landing that waits, more changes have to be searched when main turns red. The number is raised only after a trial, by the session that runs the line, and set back at once. Zero would mean that no landing may stand untested, and a finished test would be thrown away after every other landing
- **Do paths alone throw away a finished test?** They only decide the easy side. If the paths show nothing in common, the finished test counts; if they do, or cannot be read, the change is tested again. Nothing is lost but time, and the wrong answer that would hurt, two changes that touch each other, is looked for on both sides
- **May main hold something nobody has tested together?** Already today, one landing. The setting stays at one with the installation. Each change was tested on a main that is at most those few landings old, and the next complete run tests them together
- **Does a new leading machine know the waiting landings?** Not the ones of the machine before it, as today. The record says so. A machine that has no recent complete run of its own on main has to make one before it lets finished tests count, and that run tests them
- **Is GitHub asked for ever?** One question per waiting landing at a round that exists, five landings at most, and none once the answer is known. A round that fails changes nothing

### Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

## Member: When main is red at GitHub, the files it names are tested here at once

- **Harm:** from 21 to 23 December 2026 every finished GitHub test run of main was red, 67 times in a row. The test line on our own machine did not read these results: it did not check the files that failed there, and it told nobody. A fault that only shows at GitHub, on another version of Node or another system, could stay on main for days.
- **Smallest change:** the newest finished run is read every five minutes, and its failed test files go into the short check of single files that the test line already has.
- **Left out on purpose:** a red at GitHub holds nothing by itself. When main is held, how a hold ends, and the message about it are the same. The job that keeps the history of failed runs is not touched.

### Summary of the change

hostMain.ts reads the answers and writes the messages, without any side effect; serviceSeams.ts asks GitHub; LocalVerifyService.ts puts the files into the short check that exists, and tells the answer once; peerTrust.ts remembers what was told.

### Decision-point inventory

Three, all by fixed rules: which run is the newest with an answer, which test files it names, and whether the answer here was told already. No text is interpreted and no model is asked.

### 1. Over-block

None by the answer of GitHub alone. The short check takes one place in the line, behind what is running, and never more than one.

### 2. Under-block

GitHub names about ten failed tests per job. A file it does not name is not checked by this change; the next complete run here covers it. At most thirty files run at once; the message names what is over that.

### 3. Level-of-abstraction fit

Simplest sound route: the service that already decides about main on this machine and already has the short check of single files.

### Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A main that is already red here, or a check of main that is running, comes first; the short check waits. If a file also failed here on its own, both wishes share one check, and the stricter one decides what follows.

### 6. External surfaces

No new setting. Four new kinds of lines in the log of the test line: what GitHub said, what this machine said, that GitHub could not be read, and an error in the reading.

### 7. Multi-machine posture

Only the machine that leads the test line reads GitHub and checks the files. When another machine takes the lead it asks again and may send the same message once more.

### 8. Rollback cost

Revert the commit. The one remembered line about what was told is ignored by the older code.

### Conclusion

A red at GitHub is looked at within minutes, and only a fault that also shows here stops the line. The new checks run the real service with a made-up answer from GitHub: the named files start one short check on the newest main; a pass gives one message and no hold; a fail leads to the full check that can hold main, as before; an unclear answer gives a message and never counts as green. All 145 test files of tests/unit/localVerify ran green on the final code of the two changes together (S1657 and S1661). 102 of them name none of the changed files and are therefore not in the short list of this record; the complete run before the landing holds them again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One question to GitHub every five minutes; for a new red run one more question per failed test job, twenty at most. One short check at most waits in the line. One message a day at most per set of files and answer, and one when GitHub is green again.

### Evidence pointers

tests/unit/localVerify/LocalVerifyService.test.ts, tests/unit/localVerify/serviceSeams-listOpenPrs.test.ts. The new checks run the real service with a made-up answer from GitHub: the named files start one short check on the newest main; a pass gives one message and no hold; a fail leads to the full check that can hold main, as before; an unclear answer gives a message and never counts as green. All 145 test files of tests/unit/localVerify ran green on the final code of the two changes together (S1657 and S1661). 102 of them name none of the changed files and are therefore not in the short list of this record; the complete run before the landing holds them again.

### Seen before

- **Searched:** every reader of GitHub runs in the code, the short check of single files, the hold of main, the open pull requests and the history of the files.
- **Found:** one reader looks at failed runs every six hours for a list of past failures; nothing asks our own machine whether the same files fail here.
- **Not a repeat:** the short check exists for a file that failed once on main here. This change gives it a second source.
- **Honest limit:** GitHub names about ten failed tests per job. More files may have failed than it names.

### Constitution check

One completed run, 113 standards, seven possible points, all answered; two led to a change in the code.

- **Can a failed file be dropped without a word?** The check was right. Only so many failed jobs are read and so many files run at once. What is over the limit is now named in the message, like the failed jobs that name no file
- **Can a red that only GitHub sees be forgotten?** The check was right. It was told once until GitHub is green again. Now it is told again after a day while it stays red
- **Is a second red lost while the first one waits?** No. The newest red run replaces the older one, because it also shows what still fails. If its files are not covered by the check that waits, they are checked right after it
- **Is GitHub asked for ever?** One question every five minutes is the pace itself; a failure does not make it faster. Three failures in a row are written to the log
- **Must a red at GitHub not stop main?** Not alone. For three days in December every finished run there failed on tests that pass here. The files are run here at once, and a red here holds main as before
- **How is it known whether this helps?** Each red at GitHub and each answer of this machine is a line in the log, with commit and files. A run that a newer one overtook is not lost: the newest finished run shows what still fails
- **Why is it on from the start?** It reads, runs a check that exists, and tells the session that runs the line. It deletes nothing, spends nothing and writes to no person

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole program and the tests on 26 December 2026.

**Verdict:** PASS on the code

1. The reader compared the way failure notes are read with three real red runs of main at GitHub. The title of a note gives the test file. An error without a file is named in the message as not checked here, which is right.
2. The short check may start on a main that has not passed whole here yet, but only for a red from GitHub. All other conditions stay.
3. No clear answer starts no full run and never counts as green. A red here leads to the full run and the hold as before.
4. The fifteen minutes do not run while main is already red here.
5. Noted, not a fault: the message also remembers the names of failed jobs. If the same fault moves to another part of the tests, it is told once more.

Tier 1. Runtime file: src/localVerify/hostMain.ts, src/localVerify/LocalVerifyService.ts, src/localVerify/serviceSeams.ts, src/localVerify/peerTrust.ts. Test file: tests/unit/localVerify/LocalVerifyService.test.ts, tests/unit/localVerify/serviceSeams-listOpenPrs.test.ts.

- **Harm removed.** From 21 to 23 December 2026 every finished GitHub test run of main was red, 67 times in a row. The test line on our own machine did not read these results: it did not check the files that failed there, and it told nobody. A fault that only shows at GitHub, on another version of Node or another system, could stay on main for days.
- **Smallest change.** The newest finished run is read every five minutes, and its failed test files go into the short check of single files that the test line already has.
- **Left out on purpose.** A red at GitHub holds nothing by itself. When main is held, how a hold ends, and the message about it are the same. The job that keeps the history of failed runs is not touched.
- **Over-block and under-block.** Over-block: none by GitHub alone; a file that fails here for another reason leads to the same full check as today. Under-block: a fault that only GitHub can show does not hold main, it is only told.
- **Failure.** If GitHub cannot be read, nothing changes and the next round asks again; three times in a row is written to the log. If the short check gives no clear answer, that is told and does not count as green.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the test line reads GitHub and checks the files. When another machine takes the lead it asks again and may send the same message once more.
- **External surfaces.** No new setting. Four new kinds of lines in the log of the test line: what GitHub said, what this machine said, that GitHub could not be read, and an error in the reading.
- **Rollback.** Revert the commit. The one remembered line about what was told is ignored by the older code.
- LIVE: on with the installation.

### Seen before

- **Searched:** every reader of GitHub runs in the code, the short check of single files, the hold of main, the open pull requests and the history of the files.
- **Found:** one reader looks at failed runs every six hours for a list of past failures; nothing asks our own machine whether the same files fail here.
- **Not a repeat:** the short check exists for a file that failed once on main here. This change gives it a second source.
- **Honest limit:** GitHub names about ten failed tests per job. More files may have failed than it names.

### Constitution check

One completed run, 113 standards, seven possible points, all answered; two led to a change in the code.

- **Can a failed file be dropped without a word?** The check was right. Only so many failed jobs are read and so many files run at once. What is over the limit is now named in the message, like the failed jobs that name no file
- **Can a red that only GitHub sees be forgotten?** The check was right. It was told once until GitHub is green again. Now it is told again after a day while it stays red
- **Is a second red lost while the first one waits?** No. The newest red run replaces the older one, because it also shows what still fails. If its files are not covered by the check that waits, they are checked right after it
- **Is GitHub asked for ever?** One question every five minutes is the pace itself; a failure does not make it faster. Three failures in a row are written to the log
- **Must a red at GitHub not stop main?** Not alone. For three days in December every finished run there failed on tests that pass here. The files are run here at once, and a red here holds main as before
- **How is it known whether this helps?** Each red at GitHub and each answer of this machine is a line in the log, with commit and files. A run that a newer one overtook is not lost: the newest finished run shows what still fails
- **Why is it on from the start?** It reads, runs a check that exists, and tells the session that runs the line. It deletes nothing, spends nothing and writes to no person

### Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

## Member: Main is run once when nothing else would test two landings together

- **Harm:** a finished change may land although another one landed meanwhile, when the two share no file. A complete run must then test both together. From 22 to 26 December 2026 that happened ten times, and each time the run of another change followed within 3 to 24 minutes, only because one was waiting. When nothing waits, nothing runs: main itself is checked once a day, and after the last of these landings, on 26 December, no green run of main had followed thirteen hours later. A fault between the two changes could stay on main for that long. While reading the code on 27 December 2026 a second fault was found: a green run of main did not take the landing off the list of untested ones, although the description of that list says it does.
- **Smallest change:** one more reason to start in the function that already starts the daily check of main, with the same limits. The list of untested landings exists; it is only read here.
- **Left out on purpose:** the daily check and where it runs, the way a red main is handled, and the number of landings that may be untested at once are the same.

### Summary of the change

LocalVerifyService.ts asks for the oldest untested landing where it decides about the daily check, and remembers the last complete green run of main for the list, and keeps this run for the machine changes are reserved for; landingApart.ts holds the two times.

### Decision-point inventory

One, by fixed rules: is a landing old enough, and is another run about to test it. No text is interpreted and no model is asked.

### 1. Over-block

None. No change is held back. If a waiting change overtakes main and tests the two together first, main still runs once more than needed.

### 2. Under-block

If the list cannot be read or the commit of the landing is not named yet, main is not started; the daily check still comes. A restart that cuts off the run of main starts it once more; a run that ended green has already emptied the saved list.

### 3. Level-of-abstraction fit

Simplest sound route: the function that already decides when main runs by the clock, and the list that already names the landings.

### Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

If the daily check is due at the same moment, that one is taken and serves both. A main that is already waiting or running, or is red, comes first. The credit for an equal tree does not cancel this run.

### 6. External surfaces

No setting. Two new kinds of lines in the log of the test line: that main was started for a landing, and that the list could not be read. The count of the runs started by the clock (lossCounters.ts) does not include these runs.

### 7. Multi-machine posture

Only the machine that leads the test line starts the run. The run goes where ordinary changes go: when they are reserved for a preferred machine, it is kept for that one for twenty minutes, and then this machine takes it. Where main has to run here, because its own daily check is due or main is not healthy, it runs here. When another machine takes the lead, the list goes by what that machine has saved.

### 8. Rollback cost

Revert the commit. Nothing is saved in a new form.

### Conclusion

Two changes that landed beside each other are tested together soon, also when nobody else is waiting. In the log of the test line from 22 to 26 December 2026 ten changes landed beside another one. The next green run of another change ended 3 to 24 minutes later, the next green run of main 39 to 272 minutes later, and after the last of them none had come within thirteen hours. The new checks run the real service with a made-up second machine and clock: nothing after nine minutes and one run of main after ten; no run while a complete one that began after the landing is under way; twenty minutes when a change waits; none for a list that cannot be read. With both machines free the run goes to the one changes are kept for, and to the leading one after twenty minutes when that one does not answer. A green run empties the list.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most one run of main per commit of main. It ends with the landing off the list, or with a red that is handled as today.

### Evidence pointers

tests/unit/localVerify/peerVerifier.test.ts. In the log of the test line from 22 to 26 December 2026 ten changes landed beside another one. The next green run of another change ended 3 to 24 minutes later, the next green run of main 39 to 272 minutes later, and after the last of them none had come within thirteen hours. The new checks run the real service with a made-up second machine and clock: nothing after nine minutes and one run of main after ten; no run while a complete one that began after the landing is under way; twenty minutes when a change waits; none for a list that cannot be read. With both machines free the run goes to the one changes are kept for, and to the leading one after twenty minutes when that one does not answer. A green run empties the list.

### Seen before

- **Searched:** every place that starts a run of main, the list of untested landings, the order of the waiting line, the open pull requests and the history of the files.
- **Found:** main is started after a landing without a credit, by a red, and by the clock; none of them looks at the list.
- **Not a repeat:** the check by the clock answers how old the last own check is, not whether two changes were ever tested together.

### Constitution check

One completed run, 113 standards, four possible points, all answered; one led to a clearer text, none to a change in the code.

- **Why wait ten minutes when nothing else is running?** The next change's own run is the same proof and costs nothing extra. In the ten landings that were measured it followed within 3 to 24 minutes, six of them within 11. A run of main takes a machine for about half an hour, so it is started only when that free proof does not come
- **Why keep it twenty minutes for the preferred machine while the leading one is free?** The leading machine also serves the working sessions, and a full run there slows them. Nothing is held during the wait: changes go on landing by their own rules. After twenty minutes the leading machine takes the run
- **Can a change of the leading machine lose a landing?** The list is kept by each leading machine, as before this change. A new one needs a complete run of main of its own first, and the daily check follows; both test all that has landed. This change makes nothing worse there and does not promise more
- **Can restarts repeat the run without end?** No. The list is saved, and a green run empties it as soon as it ends, so a later restart finds nothing to prove. Only a run that a restart cuts off is started again, at most once per restart

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole program and the tests on 27 December 2026.

**Verdict:** PASS on the code, after one repair

1. The reader found that with the settings in use the new run of main would have started on the leading machine, not on the one that tests the changes. A rule that keeps main's own daily check there also caught this run. The first test did not show it, because it marked the leading machine as busy. The run is now kept for the machine that changes are reserved for.
2. If that machine does not answer, the leading machine takes the run after twenty minutes. A test shows both.
3. Where main has to run on the leading machine, it still does: when main is not healthy, when its base is not known, and when its own daily check is due.
4. The run starts once per head, and never beside another run of main that waits or runs.
5. Noted, not a fault: a machine that reads as busy is not given main. If it still reads as busy after its last run has ended, this run waits, at most twenty minutes, and then goes to the leading machine.

Tier 1. Runtime file: src/localVerify/LocalVerifyService.ts, src/localVerify/landingApart.ts. Test file: tests/unit/localVerify/peerVerifier.test.ts.

- **Harm removed.** A finished change may land although another one landed meanwhile, when the two share no file. A complete run must then test both together. From 22 to 26 December 2026 that happened ten times, and each time the run of another change followed within 3 to 24 minutes, only because one was waiting. When nothing waits, nothing runs: main itself is checked once a day, and after the last of these landings, on 26 December, no green run of main had followed thirteen hours later. A fault between the two changes could stay on main for that long. While reading the code on 27 December 2026 a second fault was found: a green run of main did not take the landing off the list of untested ones, although the description of that list says it does.
- **Smallest change.** One more reason to start in the function that already starts the daily check of main, with the same limits. The list of untested landings exists; it is only read here.
- **Left out on purpose.** The daily check and where it runs, the way a red main is handled, and the number of landings that may be untested at once are the same.
- **Over-block and under-block.** Over-block: none; nothing is held or refused by this change. Under-block: a landing whose commit is not named yet waits until it is.
- **Failure.** If the run of main ends in an error, the usual repeats follow, and after them nothing more for this commit. A red goes the usual way: repeat, hold and message.
- **Does the server wait?** At most twenty minutes for the preferred machine; then this machine runs it.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the test line starts the run. The run goes where ordinary changes go: when they are reserved for a preferred machine, it is kept for that one for twenty minutes, and then this machine takes it. Where main has to run here, because its own daily check is due or main is not healthy, it runs here. When another machine takes the lead, the list goes by what that machine has saved.
- **External surfaces.** No setting. Two new kinds of lines in the log of the test line: that main was started for a landing, and that the list could not be read. The count of the runs started by the clock (lossCounters.ts) does not include these runs.
- **Rollback.** Revert the commit. Nothing is saved in a new form.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that starts a run of main, the list of untested landings, the order of the waiting line, the open pull requests and the history of the files.
- **Found:** main is started after a landing without a credit, by a red, and by the clock; none of them looks at the list.
- **Not a repeat:** the check by the clock answers how old the last own check is, not whether two changes were ever tested together.

### Constitution check

One completed run, 113 standards, four possible points, all answered; one led to a clearer text, none to a change in the code.

- **Why wait ten minutes when nothing else is running?** The next change's own run is the same proof and costs nothing extra. In the ten landings that were measured it followed within 3 to 24 minutes, six of them within 11. A run of main takes a machine for about half an hour, so it is started only when that free proof does not come
- **Why keep it twenty minutes for the preferred machine while the leading one is free?** The leading machine also serves the working sessions, and a full run there slows them. Nothing is held during the wait: changes go on landing by their own rules. After twenty minutes the leading machine takes the run
- **Can a change of the leading machine lose a landing?** The list is kept by each leading machine, as before this change. A new one needs a complete run of main of its own first, and the daily check follows; both test all that has landed. This change makes nothing worse there and does not promise more
- **Can restarts repeat the run without end?** No. The list is saved, and a green run empties it as soon as it ends, so a later restart finds nothing to prove. Only a run that a restart cuts off is started again, at most once per restart

### Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.
