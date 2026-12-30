# Side-Effects Review — Group: agreed reports are really sorted, and a busy disk no longer holds the server up

**Version / slug:** `group-agreed-reports-sorted-and-a-busy-disk-holds-nobody-up`

**Change class:** correction — corrects: observed: a report whose owner agreed to send it is received and kept, but the sorting starts from another list that such a report never enters; five test files of the package threadline-mcp skipped themselves in every run, and one of their cases had expected an outdated reply without anybody noticing; on a running installation the server stood still for up to several seconds while a slow disk confirmed new lines of its journal, and among the slow steps by night this was the largest single one — surface: the sorting and the readiness review of feedback reports and the release workflow of the package threadline-mcp and every page, chat and program that waits for an answer of the server at that moment

1. **Harm, one per member:** (1) Somebody reads the exact text, taps Send it, and nothing ever happens with the report. It is kept for 90 days and deleted unread, and both sides believe it is being looked at. This was found on 29 December in a trial with an invented report, before receiving is switched on. (2) Five test files start the finished package beside a real agent and let the two talk. They need parts that our test computers do not have, so they stepped aside in every run. A test that always steps aside looks like a test that has nothing to complain about, and one of the ten cases no longer fitted. (3) The server writes its newest journal lines several times a second if there are any, and then waits until the disk confirms them. When the disk is busy this takes seconds, and nothing else is answered in that time.
2. **Smallest change:** (1) When a run starts, each kept text with a valid yes that has no entry yet gets one entry and one group of its own. The entry holds the number, the kind and the time, never a word of the report. LIVE: with the installation; it acts only where the sorting of reports is switched on. (2) The workflow that publishes the package runs these five files first. A failed or skipped case stops the release. The outdated case now looks at both kinds of reply, and it waits for the message itself instead of a fixed time. (3) The regular writing puts the lines into the file as before and lets the disk confirm them in the background. The mark for safe lines moves only after that, as before. LIVE: on with the installation.
3. **Left out:** (1) Joining reports about the same problem stays with the sorting itself. The reports that came the old way, without a yes, are not touched. The step that repairs problems gets no reports from this change. (2) The package itself, Instar itself, and the runs on our own test computers, where the five files still step aside. (3) The lines that arrive from other computers, the place where the mark itself is saved, and any change of what is written, how often, or how long it is kept.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A report its owner agreed to send reaches the sorting | group-agreed-reports-sorted-and-a-busy-disk-holds-nobody-up.md | upgrades/side-effects/agreed-reports-sorted-and-a-busy-disk-holds-nobody-up.eli16.md |
| The package threadline-mcp is tested before its release | group-agreed-reports-sorted-and-a-busy-disk-holds-nobody-up.md | upgrades/side-effects/agreed-reports-sorted-and-a-busy-disk-holds-nobody-up.eli16.md |
| The server keeps answering while the disk confirms its journal | group-agreed-reports-sorted-and-a-busy-disk-holds-nobody-up.md | upgrades/side-effects/agreed-reports-sorted-and-a-busy-disk-holds-nobody-up.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** the three share no file, and each repairs something that was thought to work, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the reports a revert does. For the package a revert does. For the journal a revert is enough.

## Side-effects questions

1. **Over-block:** A report without a valid yes gets no entry, and one number from two senders belongs to nobody. A release of the package stops when one of these cases fails or is skipped. The journal refuses nothing.
2. **Under-block:** Two reports about one problem stand apart until the sorting joins them. The new job itself has not run yet; it runs only on the main line and is read right after the landing. With a disk that never answers the lines stay in memory and nothing counts as safe; before, the whole server stood still in this case.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the yes of the owner opens a report, and it is looked up again before each question. The workflow keeps the rights it had. The journal gives nobody a right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The yes is looked up again before every question to a model, so a report that is taken back is read no further. The landing itself starts the workflow; it publishes nothing, because the version of the package stays the same. The mark that other computers read moves only after the confirmation, as before; no other change of this group touches the journal.
6. **External surfaces:** None on a screen; a report that somebody agreed to send is sorted; The release of the separate package threadline-mcp; None; the journal files keep their form and their place.
7. **Multi-machine posture:** The entry stands in the store of the computer that receives and sorts the reports; other computers hold none. The workflow runs at the code host and touches none of our computers. Each machine confirms its own journal; what other computers may read still moves only after the confirmation.
8. **Rollback cost:** revert the commit, or one member's files. After a revert agreed reports are kept and not sorted, as before; entries that were made stay without words. After a revert the package is published without these five files again. After a revert the server waits for the disk again; the journal files keep their form.

## Framework generality

The sorting works the same way, whichever model answers its questions. The five files use the reply of an agent, not of a certain program. The journal belongs to the server and works the same for each agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change and joined with the main line exactly fifteen of the 36 cases of the four test files fail. With it all 425 cases of the 43 named files pass on Linux and a Mac, none skipped.
- All 28 cases of eight files pass on Linux in two runs, none skipped, and the 151 named files pass. With the old workflow exactly one of the eleven new cases fails, as planned.
- Without the change nine of the ten new cases fail, each on its assertion; the tenth protects the behaviour of today. With it 2,208 of 2,211 cases of 178 files pass on Linux, 3 are skipped there because they need a voice tool, and 364 cases of 8 files pass on a Mac.

## 6b. Operator-surface quality

No page for the reports changes. No page for the package. No page for the journal.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added; the sorting uses its runs, and the journal keeps its interval. The reports use the runs that exist; no new loop. The workflow runs when the package or its tests change on the main line; no timer. The journal keeps its present interval; no new loop is added.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A report its owner agreed to send reaches the sorting: 2026-12-28 #5570 "The sorting of reports reads only what their senders agreed to"; 2026-12-29 #5667 "Only a yes to our own sentence lets an AI read a report"; 2026-12-28 #5619 "A sorting run without an agreed report is no failure".
  - The package threadline-mcp is tested before its release: 2026-12-26 #5339 "A publish of threadline-core counts on from the number npm already has"; 2026-12-27 #5421 "Main runs its long tests once an hour"; 2026-12-27 #5414 "The run of main at the code host tests every file once".
  - The server keeps answering while the disk confirms its journal: Earlier landed changes: none near. Words searched: confirms, owes, answering, journal, regular, disk, writing, power.
- **Differs:** The yes and the kept text were there; the entry that leads the sorting to them is new. The five files existed and stepped aside; now they decide about a release. The server waited for the disk itself before; now only a caller who asks for it waits.

## Constitution check

Checked for each change by 30 December 2026 (one check for the reports; one check for the package; one check for the journal), every run completed; every point is answered in the member's record: One completed check for the reports with six points, all answered in its record, One completed check for the release of the package, answered in its record, One completed check for the journal, its eight remarks answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A report its owner agreed to send reaches the sorting

- **Harm:** somebody reads the exact text, taps "Send it", and nothing ever happens with the report. It is kept for 90 days and deleted unread, and both sides believe it is being looked at.
- **Smallest change:** when a run starts, each kept text with a valid yes that has no entry yet gets one entry and one group of its own. The entry holds the number, the kind and the time, never a word of the report.
- **Left out on purpose:** joining reports about the same problem stays with the sorting itself. The reports that came the old way, without a yes, are not touched. The step that repairs problems gets no reports from this change.

### Summary of the change

readAgreedTexts now returns each text under a name made of sender, number and digest of the approval (agreedEntry), and leaves out texts older than 90 days. FeedbackProcessingService.admitAgreed writes one group and one processed row for each name that has none; the group is written first, so that a stop in between is finished by the next run. Clustering never offers such a group to a report from the old way. The triage and the readiness review compare the texts of their run with the folder before each call and after each answer (takenBack). In the triage that covers the first question, its repeat, the second opinion and the weekly check. What the triage model writes about such a report, a summary and a short description, is not stored; only its decision is.

### Decision-point inventory

The permission of the owner decides, and it is looked up again before every question. No model decides it.

### 1. Over-block

A run stops for a withdrawal that concerns a report it had not asked about yet.

### 2. Under-block

A question that has left cannot be called back. An entry without words stays after a withdrawal: a number, a kind, a time and what the sorting decided, for example how urgent it was.

### 3. Level-of-abstraction fit

Simplest sound route: the start of a run, where the groups are collected, and the one function that gives out the agreed texts.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The entry is made before any model is asked.

### 4. Signal and authority

No authority changes. The permission of the owner is asked more often. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The limits stay: the daily number of reports a model reads, one collecting machine, one model approved for the review. The receiving of reports, the triage and the repairs keep their own switches.

### 6. External surfaces

The list of groups that the sorting works on. Its new lines have a fixed heading that names no content.

### 7. Multi-machine posture

Only the machine that collects the reports holds the texts and the list. Nothing is copied to another one. For a team: the entry names no sender, and nobody may read more than before.

### 8. Rollback cost

Revert the commit. The entries stay in the store without words and are then groups that no model may read.

### Conclusion

What an owner agreed to send is looked at, and what is taken back leaves an entry without any of its words. Without the change exactly 15 of 36 cases fail: an agreed report gets no entry and no group, a report taken back while a run works with it is still asked about, and a text whose time is over is still read. With the change all 36 pass, and so do the 425 cases of the 43 near files.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One entry for each approval, never a second one. A run that was stopped is followed by the ordinary next one; nobody is asked.

### Evidence pointers

a new file, tests/unit/feedback-factory/agreed-arrival.test.ts, new cases in agreed-reports and drain-readiness-chunking, and the fixture that gives test reports their permission. Without the change exactly 15 of 36 cases fail: an agreed report gets no entry and no group, a report taken back while a run works with it is still asked about, and a text whose time is over is still read. With the change all 36 pass, and so do the 425 cases of the 43 near files.

### Seen before

- **Searched:** every place that adds a report to the list, every reader of the kept texts, and the open changes on the same files.
- **Found:** the list is filled only by the old way over the web address. The kept texts are used only for words of reports that stand in the list already.
- **Differs:** the two ways were built one after the other, and nothing joined them.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named six points. Four of them are about limits that stood before this change and are kept by it.

- **Ninety days is a fixed end.** The owner of a report is told this number before saying yes, so it is a promise and not a guess. This change only keeps it to the hour instead of to the next daily clearing.
- **The daily number of reports may hold back an urgent one.** The limit is older and unchanged. A report held back is first on the next day, long before its 90 days are over.
- **Only one machine collects.** Unchanged. A report that is taken back must be gone everywhere at once, and one place to look is what makes that true. If the machine is away, the sender's program keeps the report and offers it again.
- **Only one model reviews.** Unchanged, and part of what the approval of the review names. Another model is another approval.
- **One report taken back stops the run for all.** Right, and chosen. A question holds several reports and their neighbours, so leaving one out means building the question anew. The next run does exactly that, usually within the hour, and nothing of the others is lost. Taking a report back is rare.
- **An entry could count as done although nobody read the report.** No. The entry says "sorted into a group", and the group itself stays open and due until a review has decided about it. It leaves only when its owner takes the report back or its time is over.

**Simplest route.** One entry for each yes, made where a run already begins. No second list, no new store and no job of its own.

### Second-pass review

**Reviewer:** echo-identity-and-security-levels, not the author
**Verdict:** PASS on the code, after two changes

- The design was read first. The reviewer asked for a name that binds sender, number and approval, so that a yes can never attach its words to an old report with the same number, and for a new look at the permission before every question.
- First reading: the weekly check still graded an answer about a report taken back meanwhile. It now looks again right after the answer, gives no grade and leaves its sample open.
- First reading: a text whose 90 days are over could still be read until the daily clearing. It is left out at every read now.
- After that PASS the author found that the triage model's own summary of such a report was stored and would have outlived a withdrawal. It is not stored now. The reviewer read this difference too, and the PASS stands.
- The reviewer accepts the stated limit: a question that has already left cannot be called back.
- The reviewer read the cases and did not run them. The runs stand below as evidence of their own.

Tier 1. Runtime file: src/feedback-factory/agreedReports.ts, the drain, the triage, the processing service, the store and two small files of the processor. Test file: a new file, tests/unit/feedback-factory/agreed-arrival.test.ts, new cases in agreed-reports and drain-readiness-chunking, and the fixture that gives test reports their permission.

- **Harm removed.** Somebody reads the exact text, taps "Send it", and nothing ever happens with the report. It is kept for 90 days and deleted unread, and both sides believe it is being looked at.
- **Smallest change.** When a run starts, each kept text with a valid yes that has no entry yet gets one entry and one group of its own. The entry holds the number, the kind and the time, never a word of the report.
- **Left out on purpose.** Joining reports about the same problem stays with the sorting itself. The reports that came the old way, without a yes, are not touched. The step that repairs problems gets no reports from this change.
- **Over-block and under-block.** Two reports about the same problem make two groups at first, even with the same heading. The sorting may name one the duplicate of the other. If two senders use the same number, neither report is read. If any report is taken back during a run, the whole run stops and the rest waits for the next one.
- **Failure.** The list of sorted groups shows no summary of such a report; whoever may read it finds the words in their locked place. If the list is not read to its end, no entry is made and the next run tries again. If the folder of kept texts cannot be read, the run fails visibly instead of sorting without it. A report taken back in the moment in which the question to the model is already on its way cannot be called back; its answer is thrown away.
- **Does the server wait?** No. One look at the kept texts at the start of a run and one before and after each question to a model.
- **Layer and authority.** No authority changes. The permission of the owner is asked more often. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that collects the reports holds the texts and the list. Nothing is copied to another one. For a team: the entry names no sender, and nobody may read more than before.
- **External surfaces.** The list of groups that the sorting works on. Its new lines have a fixed heading that names no content.
- **Rollback.** Revert the commit. The entries stay in the store without words and are then groups that no model may read.
- LIVE: with the installation, for agents that receive reports. Receiving and triage are switched on by steps of their own.

### Seen before

- **Searched:** every place that adds a report to the list, every reader of the kept texts, and the open changes on the same files.
- **Found:** the list is filled only by the old way over the web address. The kept texts are used only for words of reports that stand in the list already.
- **Differs:** the two ways were built one after the other, and nothing joined them.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named six points. Four of them are about limits that stood before this change and are kept by it.

- **Ninety days is a fixed end.** The owner of a report is told this number before saying yes, so it is a promise and not a guess. This change only keeps it to the hour instead of to the next daily clearing.
- **The daily number of reports may hold back an urgent one.** The limit is older and unchanged. A report held back is first on the next day, long before its 90 days are over.
- **Only one machine collects.** Unchanged. A report that is taken back must be gone everywhere at once, and one place to look is what makes that true. If the machine is away, the sender's program keeps the report and offers it again.
- **Only one model reviews.** Unchanged, and part of what the approval of the review names. Another model is another approval.
- **One report taken back stops the run for all.** Right, and chosen. A question holds several reports and their neighbours, so leaving one out means building the question anew. The next run does exactly that, usually within the hour, and nothing of the others is lost. Taking a report back is rare.
- **An entry could count as done although nobody read the report.** No. The entry says "sorted into a group", and the group itself stays open and due until a review has decided about it. It leaves only when its owner takes the report back or its time is over.

**Simplest route.** One entry for each yes, made where a run already begins. No second list, no new store and no job of its own.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The entry is made before any model is asked.

## Member: The package threadline-mcp is tested before its release

### What this change holds

Harm. Five test files try the package threadline-mcp against a real Instar agent. They need the parts of that package, and no computer that runs our tests has them, so all ten cases skipped themselves everywhere. One of them has been wrong since 20 October 2026, and nobody could see it.
Smallest change. The release workflow of the package gets one more job that installs those parts and runs the five files. Without its green nothing is published, and a skipped case counts as a failure. The one wrong case is brought up to date, and where it slept for a second and a half it now waits for the message itself.
Left out. Landings do not wait for this job. No secret and no permission of the workflow changes, and nothing was published to try it.

### Decision points

One, by a fixed comparison: the package is published only if all ten cases ran and passed.

### Over-block and under-block

Over-reach: a passing trouble of the machine at GitHub can turn the job red and hold a release of the package; it is started again by hand. Under-reach: the job runs on main only, not on a pull request. A change in src/threadline that breaks the package is therefore seen after its landing. The builder of this change looks at each red run.

### Failure modes

The parts cannot be installed, or a case is skipped: the job is red and nothing is published. The job itself runs for the first time after this change has landed, because it only runs on main; the builder reads that first run. It publishes nothing, because the version of the package stays the same. Until then it is shown only that the same five files pass on the same kind of machine.

### Self-action

None added.

### Class-Closure Declaration

`unbounded-self-action`: guard, no release without the ten cases (tests/unit/publish-threadline-mcp-workflow.test.ts).

### Signal vs authority

No judgement: two numbers are compared, cases passed and cases in all.

### Multi-machine posture

machine-local BY DESIGN: it only concerns one job on a machine at GitHub.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back; the package is then published after its own tests only, as before.

### Seen before

- **Searched:** all workflows for a place that runs these five files, the history of the one wrong case, and the list of cases that are skipped on every machine of ours.
- **Found:** no place ran them. The product has encrypted replies to paired agents on every sending path since 20 October 2026; the case was older.
- **Differs:** the package keeps its own tests; this adds the conversation with Instar.

### Constitutional review

One run of the conformance check on 30 December 2026 against all 113 standards, two possible findings, both read and answered here:
- "Zero-Failure": the new job runs only after a landing, so a broken package can reach main. True, and named above under failure modes. Before this change the same break reached main too, and nobody saw it, not even at the release. Now it is seen right after the landing and stops the release. Running the job on each pull request as well would make every landing wait for a package that rarely changes.
- "Constitutional Traceability": this section was still empty when the check ran. The standards this change serves are "Zero-Failure" and "Testing Integrity": ten cases that skipped themselves everywhere run again, and a skipped case counts as a failure.

### Second-pass review

**simplestRobustRoute** Outcome: a release of the package has talked to a real Instar agent first. Failure prevented: ten cases that step aside everywhere and grow old unseen. Simpler route: install the parts on every test computer; it fails because every full run would pay for a package that rarely changes. Guard: the test that reads the workflow.

**Reviewer:** Claude Builder Two, who knows the release workflows and did not write this change, read it on 29 December 2026 and read the repaired form on 30 December 2026: CODE PASS on 0be1ad7d. The reader checked that the answer cannot be missed now that the test waits for the message instead of a fixed time, and that the test goes red after 15 seconds if the message never comes. Two things belong in this record at the reader's wish. The new job runs for the first time after the landing, because it only runs on main; the builder reads that first run. And it does not run on a pull request, so a break that comes from src/threadline is seen after its landing; the builder looks at each red run.

## Member: The server keeps answering while the disk confirms its journal

### Three questions

1. **Harm removed, and how often:** the server writes its newest journal lines several times a second if there are any, and then waits until the disk confirms them. When the disk is busy, this takes seconds. Nothing else is answered in that time. It was measured on a running installation: among the slow steps by night this was the largest single one.
2. **Smallest change:** the regular writing puts the lines into the file as before and lets the disk confirm them in the background. The mark "safe up to here" moves only after that, as before.
3. **Left out on purpose:** the lines that arrive from other computers, which have a file of their own; the place where the mark itself is saved; any change of what is written, how often, or how long it is kept.

### What is known and what is inferred

- Opening the file, writing the lines and saving the mark still happen in the server itself. Only the wait for the disk is gone from the regular writing.
- Whoever asks for a flush without saying that it need not wait, and closing the journal, still wait for the disk.
- While the disk owes an answer, the regular writing lets new lines gather in memory. If the power fails or the server is killed in that time, they are missing, unless a reader or a waiting caller wrote them out. This was so before for the lines of one short interval; with a slow disk it can now be some seconds. A normal stop writes them.
- A reader may see a line shortly before the disk has confirmed it. This was so before for other programs that read the file, and after a refused confirmation. The line is lost only if the power fails in just that time; a crash of the server alone does not lose it. Before the program starts or continues a conversation because of the journal, it writes a line of its own and waits until that one is safe, and the older lines are always confirmed first. Some internal reminders and the regular note are sent without that wait, as before; at worst one comes twice.
- If another computer asks for new lines in just that moment, it can receive such a line too. That part is being changed in a repair of its own, which is already in work.
- Each reader that writes while the disk owes an answer keeps one file open until the answer is there. With a disk that never answers this number grows.
- After a refused confirmation a later one can move the mark past the lines that failed. This is as before: the failure is counted and logged.

### What changes

- `src/core/CoherenceJournal.ts`: `flush({ wait: false })` writes the lines and asks the disk in the background, one file after the other. `flush()` and `close()` first settle what is still open. A failed confirmation is treated as before: counted, logged, the lines are not written again and do not count as safe.
- `src/commands/server.ts` and `src/core/ProjectMomentumUnion.ts`: three readers that only need the newest lines in the file no longer wait for the disk. Their lines are written also while the disk still owes an answer for earlier ones, so a read never misses a line that was just made.
- Waiting for one certain line to be safe no longer holds up the server. Only when its time is over, the disk is waited for once more before the write is called failed.

### 1. Over-block

Nothing is refused.

### 2. Under-block

A disk that answers never: the lines stay in memory and nothing counts as safe. Before, the whole server stood still in this case. Whoever waits for one certain line is told after the set time, and that last look waits for the disk as before.

### 3. Level-of-abstraction fit

In the journal itself, at the one place that waits for the disk. All its users gain from it without a change of their own.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

No new number. Only one confirmation is open at a time, so that the oldest line is always the first to be safe. Users rely on this order: a line of their own that is safe means that everything they read before is safe too.

### 5. Interactions

The mark that other computers read moves only after the confirmation, as before. The observer that passes new lines on is called after the confirmation too, as before. A flush that waits, during an open question, asks the disk itself and ignores the late answer.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Pages and chats no longer wait until a busy disk has confirmed the journal.

### Self-action
unbounded-self-action: none; the same regular writing as before. One question to the disk at a time, and a refused one is not repeated.

### Simplest robust route
simplestRobustRoute: Required outcome: the server answers while the disk is busy, and no line counts as safe before the disk has confirmed it. Failure prevented: a pause of seconds for everybody, and a reader that misses a line just written. Ruled out: a second program or thread for the journal, which would need its own rules for closing and for order; writing without any confirmation, because other computers rely on it. Guard: a case for each rule with a disk that answers only when the test says so.

### 7. Multi-machine posture
machine-local BY DESIGN: Each computer writes its own journal file and confirms it itself. machine-local-justification: hardware-bound-resource, because the confirmation is that of the disk in this computer. The mark that other computers are told names only confirmed lines, as before.

### Team posture
Who may see and who may act: unchanged.

### 8. Rollback cost
Revert the commit. The journal files under `state/coherence-journal/` keep their form and their place.

### Seen before

- **Searched:** the landed changes to the journal and to pauses of the server, for "fsync", "fdatasync", "flush" and "event loop"
- **Nearest landed change:** 2026-12-24 #5148, a starting session no longer makes the server wait for the disk. There a look at folders no longer holds the server; here it is the confirmation of written lines
- **Found:** the lines from other computers already save their own mark in the background, and the reading of the whole journal was made cheaper; the confirmation of the own lines was left as it was
- **Differs:** this is the own journal and the wait for the disk.

### Constitution check

The check completed once, on 30 December 2026 at 03:26, on the program that is handed in and on this paper. The program was not changed after this run; the paper got the sentences named below. The eight remarks of that run:
(1) Only one confirmation is open at a time, although two files could be confirmed side by side. ANSWER: kept. The order is what others rely on: when a line of their own is safe, everything they read before is safe too. The paper now says so.
(2) Readers can leave more and more files open behind a disk that does not answer. ANSWER: true, and now named under the known limits. Before, the whole server stood still in that case.
(3) Lines can wait in memory for ever if the disk never answers. ANSWER: kept. Nothing can make them safe without the disk, and they do not count as safe. Whoever waits for one line is told after the set time.
(4) That last look after the set time waits for the disk. ANSWER: kept, as before. Without it a write would be called failed while the disk is only slow. It happens once, at the end of that time, no longer at every look.
(5) Another computer can receive a line that is not yet confirmed. ANSWER: true and named. It needs a loss of power in just that time.
(6) That part is left to a change of its own, without saying where it stands. ANSWER: the paper now says that this repair is already in work.
(7) After a refused confirmation the mark can later move past the failed lines. ANSWER: true, as before this change, and now named.
(8) The paper promised answers "without a pause", and the tests do not measure a whole server. ANSWER: the sentence now promises only what is shown: nobody waits for the confirmation any more. The tests hold the answer of the disk back and look whether the program goes on. After the installation the same record of slow steps is read again.

### Second-pass review

**Reviewer:** Claude Builder One (non-author), PASS on 30 December 2026 for the code. A first version was not passed: a caller that needs its lines on disk could get back too early while an earlier question to the disk was still open. It was repaired and got its own two cases. The reader then followed every user of the three places that no longer wait, and looked whether one of them does something that cannot be undone because of a line that is not yet confirmed. None needs a new wait.
