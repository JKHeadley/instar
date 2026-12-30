# Side-Effects Review — Group: the server waits less for the disk, and an undo finds its plan

**Version / slug:** `group-the-server-waits-less-for-the-disk-at-two-places`

**Change class:** correction — corrects: observed: on 29 December 2026 a server with a large usage ledger stood still again and again, up to a few seconds each time, because it read the saved position of every usage record itself and waited for the disk; on 29 December 2026 the record of slow calls on a running server named the saving of its step counts among the calls that held it up several times on one day, up to about a second each time, because every single tool call of every session wrote the file at once; the instructions for undoing a change asked for section number seven of its report, while most reports of groups carry the plan under another number — surface: every answer of the server in that moment and every answer of the server in that moment and the instructions an agent follows when it undoes a change after a fault

1. **Harm, one per member:** (1) Whoever writes, opens a page or taps can wait a few seconds: on 29 December 2026 a server with a large usage ledger stood still again and again, because it read the saved position of every usage record itself and waited for the disk. (2) Whoever writes, opens a page or taps waits as long as the disk needs: on 29 December 2026 the saving of these counts held one server up several times on one day, up to about a second each time, because every single tool call of every session wrote the file at once. (3) When a change does damage, an agent takes it back by the plan in the report of that change. Its instructions told it to read section seven. In reports of several changes that go out together the plan mostly stands under another number, once for each change. The agent would then find no plan and stop, or read the wrong section, just when somebody waits for the repair.
2. **Smallest change:** (1) The one question about all saved positions goes to the worker that already reads the long usage reports beside the server. LIVE: on with the installation. (2) Counts change in memory and share one write a minute. The writing happens beside the server. LIVE: on with the installation. (3) Five passages of one instruction text are written anew, and the same five stand in the list the updater already has for exact sentences. LIVE: on with the installation.
3. **Left out:** (1) Other reads of the usage ledger stay as they were. No copy of the positions is kept in memory, because it would have to be kept true in five places. (2) A finished reflection and a changed threshold are still written at once, because they are rare and must not be lost. The file, its place and its fields stay as they are. (3) Who authorizes an undo and how, the search for the commit, the checks, the pull request, the merge gate, and the rules against extrapolating and against forcing.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The regular look at usage records no longer makes the server wait for the disk | group-the-server-waits-less-for-the-disk-at-two-places.md | upgrades/side-effects/the-server-waits-less-for-the-disk-at-two-places.eli16.md |
| Counting tool calls no longer makes the server wait for the disk | group-the-server-waits-less-for-the-disk-at-two-places.md | upgrades/side-effects/the-server-waits-less-for-the-disk-at-two-places.eli16.md |
| The undo of a change finds its plan by what the heading means | group-the-server-waits-less-for-the-disk-at-two-places.md | upgrades/side-effects/the-server-waits-less-for-the-disk-at-two-places.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all are corrections, share no file and stand on the same release, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the ledger a revert does; there is no switch. For the counts a revert does. For the undo a revert does.

## Side-effects questions

1. **Over-block:** A long usage report that is asked for in the same moment waits until this read is done, and the other way round, because both use one queue. Nothing is refused by the counts. An undo stops and asks when the commit holds more than was authorized, also where the rest would have been harmless.
2. **Under-block:** If the worker gives no answer, the main thread asks the same question as before, so that round can still wait for the disk. Only if the program crashes can the steps of the last minute be missing from the count. The last step of a write, the renaming of the file, still runs in the server. A plan whose heading has no word for taking a change back is not found; the agent then stops and says so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The positions only choose which files are looked at. The counts only suggest a moment to look back. Who may authorize an undo is unchanged; the agent asks more often, not less. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The question waits in the existing queue of the worker. The next look starts only when the last one has ended, so questions cannot pile up. A slow write that began earlier never undoes a reflection. A write that failed is tried again a minute later. The updater carries the new sentences into installed copies through its existing list; a line somebody wrote stays.
6. **External surfaces:** None for the ledger: the answers are the same, they only come sooner; None for the counts: the answers are the same, they only come sooner in such a moment; One sentence to whoever authorized the undo, before it starts.
7. **Multi-machine posture:** The usage records lie on the computer where the work ran, and only that computer reads how far it has got in them. Each computer counts the steps of its own sessions, as before. Each computer gets the new sentences with its own update.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the server reads the positions itself again; nothing is stored. After a revert every step writes the file again; the file has the same form. After a revert installed texts keep the new sentences, which also fit the older reports.

## Framework generality

Every kind of usage record is covered, because they share this one question. The counts are kept by the server for every agent program alike. The instruction is a text every agent program reads alike.

## Self-action

unbounded-self-action: one write a minute takes the place of one write for each tool call.

## Tests

- The usage records: without the repair but with the new tests, joined with main, on a Linux machine on 29 December 2026: 21 of 25 cases of the test file pass and exactly four fail. With the repair, joined with main, on the Mac mini on 29 December 2026: all 311 cases of the 17 named files pass (235 unit, 68 integration, 8 end to end), none skipped.
- The counts: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 14 of 17 cases of the test file pass and exactly three fail. With the repair, joined with main, on the Mac mini on 29 December 2026: all 17 cases of the 1 named files pass (17 unit, 0 integration, 0 end to end), none skipped.
- The undo: without the repair but with the new tests, joined with main, on a Linux machine on 29 December 2026: 5 of 8 cases of the test file pass and exactly three fail. With the repair, joined with main, on a Linux machine and the Mac mini on 29 December 2026: all 2535 cases of the 188 named files pass (1556 unit, 476 integration, 503 end to end), none skipped.

## 6b. Operator-surface quality

No page changes for the ledger. No page for the counts. No page for the undo.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One write a minute is added, in place of one write for each step. The look keeps its pace of once a minute; the next one starts only when the last has ended. One write a minute, one at a time, only after a count has changed; it takes the place of one write for each step. Nothing repeats; an undo happens only when somebody has authorized it.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The worker read the long reports already, but not this one question. Every step wrote the file at once. The instruction named a number where the reports name a meaning.

## Constitution check

Checked for each change by 29 December 2026 (one check for the ledger; one check for the counts; one check for the undo), every run completed; every point is answered in the member's record: One completed check for the ledger against 113 standards with four remarks, all answered in its record, One completed check for the counts against 113 standards with two remarks; the interval was changed because of it, One completed check for the undo instructions against 113 standards with one point, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The regular look at usage records no longer makes the server wait for the disk

- **Harm:** Whoever writes, opens a page or taps can wait a few seconds: on 29 December 2026 a server with a large usage ledger stood still again and again, up to a few seconds each time, because it read the saved position of every usage record itself and waited for the disk.
- **Smallest change:** The one question about all saved positions goes to the worker that already reads the long usage reports beside the server.
- **Left out on purpose:** Other reads of the usage ledger stay as they were. No copy of the positions is kept in memory, because it would have to be kept true in five places. A new index would not help: the server would still wait for the disk.

### Summary of the change

The one question about all saved positions goes to the worker that already reads the long usage reports beside the server.

### Decision-point inventory

- No permission is touched. The positions only choose which files are looked at. What is counted is decided from the current position of each file, as before.
- If the worker gives no answer, the main thread asks the same question as before, so that round can still wait for the disk. If the ledger is closed meanwhile, the round ends without an error.
- A long usage report that is asked for in the same moment waits until this read is done, and the other way round, because both use one queue.

### 1. Over-block

A long usage report that is asked for in the same moment waits until this read is done, and the other way round, because both use one queue.

### 2. Under-block

If the worker gives no answer, the main thread asks the same question as before, so that round can still wait for the disk. If the ledger is closed meanwhile, the round ends without an error.

### 3. Level-of-abstraction fit

Simplest sound route: In the ledger, which already owns the worker and closes it.

### Framework generality

Every kind of usage record is covered, because they share this one question.

### 4. Signal and authority

No permission is touched. The positions only choose which files are looked at. What is counted is decided from the current position of each file, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The question waits in the existing queue of the worker. The next look starts only when the last one has ended, so questions cannot pile up.

### 6. External surfaces

Whoever uses the agent. The answers are the same, they only come sooner in that moment.

### 7. Multi-machine posture

machine-local BY DESIGN: the usage records lie on the computer where the work ran, and only that computer can read how far it has got in them. The views over all computers keep joining the finished counts as before. This change sends nothing.

### 8. Rollback cost

Revert the commit. Nothing is stored. LIVE: on with the installation, which means that there is no switch and no practice period.

### Conclusion

Other reads of the usage ledger stay as they were. No copy of the positions is kept in memory, because it would have to be kept true in five places. A new index would not help: the server would still wait for the disk. A regression test counts how often the whole table is read on the main thread. The expected count is zero.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This was the only place where the regular look reads the whole table of positions. The other question about a position asks for one file by its name.

### Evidence pointers

tests/unit/UsageLedger.asyncScan.test.ts. A regression test counts how often the whole table is read on the main thread. The expected count is zero.

### Seen before

On 29 December 2026 a server with a large usage ledger stood still again and again, up to a few seconds each time, because it read the saved position of every usage record itself and waited for the disk.

### Constitution check

The check was run once, on 29 December 2026 at 16:48 Pacific, and it completed: 113 standards, four remarks.

The way back to the main thread: kept. It is not new. It is today's behaviour, and after this change it is used only when the worker gives no answer. Leaving it out would mean that usage is silently no longer counted on a computer where the worker cannot start.

The computers: the paper now says why each computer reads its own ledger. The records lie where the work ran, and the joined views stay as they were.

Proof: a reading of the code is not a test run, and the paper does not use it as one. The test runs stand in their own section, with the red run of the old source. "On with the installation" means only that there is no switch. Whether the waits are gone is counted on a running server after the installation, over the same hours.

### Second-pass review

**Reviewer:** Codex Builder One (non-author)

**Verdict:** PASS on the code, 29 December 2026.

The reviewer compared both heads on the base. The worker opens a fresh read-only connection for each question, so it sees everything the last finished round has saved. Rounds never overlap, and the clean-up of old positions follows the round it belongs to. No caller depends on the read being finished before the first pause. Closing the ledger rejects questions that still wait, and the check behind the read then ends the round. The way back to the main thread stays open for an open ledger. All five new cases were read, with the rolled-back round and the cleaned-up position. The reviewer ran no tests.

The reading of the code does not replace the test runs, which are listed on their own.

Tier 1. Runtime file: src/monitoring/UsageLedger.ts. Test file: tests/unit/UsageLedger.asyncScan.test.ts.

- **Harm removed.** Whoever writes, opens a page or taps can wait a few seconds: on 29 December 2026 a server with a large usage ledger stood still again and again, up to a few seconds each time, because it read the saved position of every usage record itself and waited for the disk.
- **Smallest change.** The one question about all saved positions goes to the worker that already reads the long usage reports beside the server.
- **Left out on purpose.** Other reads of the usage ledger stay as they were. No copy of the positions is kept in memory, because it would have to be kept true in five places. A new index would not help: the server would still wait for the disk.
- **Over-block and under-block.** A long usage report that is asked for in the same moment waits until this read is done, and the other way round, because both use one queue.
- **Failure.** If the worker gives no answer, the main thread asks the same question as before, so that round can still wait for the disk. If the ledger is closed meanwhile, the round ends without an error.
- **Does the server wait?** The question waits in the existing queue of the worker. The next look starts only when the last one has ended, so questions cannot pile up.
- **Layer and authority.** No permission is touched. The positions only choose which files are looked at. What is counted is decided from the current position of each file, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** machine-local BY DESIGN: the usage records lie on the computer where the work ran, and only that computer can read how far it has got in them. The views over all computers keep joining the finished counts as before. This change sends nothing.
- **External surfaces.** Whoever uses the agent. The answers are the same, they only come sooner in that moment.
- **Rollback.** Revert the commit. Nothing is stored. LIVE: on with the installation, which means that there is no switch and no practice period.
- LIVE: on with the installation. Afterwards the waits for this question are counted again in the record of slow calls over the same hours.

### Seen before

On 29 December 2026 a server with a large usage ledger stood still again and again, up to a few seconds each time, because it read the saved position of every usage record itself and waited for the disk.

### Constitution check

The check was run once, on 29 December 2026 at 16:48 Pacific, and it completed: 113 standards, four remarks.

The way back to the main thread: kept. It is not new. It is today's behaviour, and after this change it is used only when the worker gives no answer. Leaving it out would mean that usage is silently no longer counted on a computer where the worker cannot start.

The computers: the paper now says why each computer reads its own ledger. The records lie where the work ran, and the joined views stay as they were.

Proof: a reading of the code is not a test run, and the paper does not use it as one. The test runs stand in their own section, with the red run of the old source. "On with the installation" means only that there is no switch. Whether the waits are gone is counted on a running server after the installation, over the same hours.

### Framework generality

Every kind of usage record is covered, because they share this one question.

## Member: Counting tool calls no longer makes the server wait for the disk

- **Harm:** Whoever writes, opens a page or taps waits as long as the disk needs: on 29 December 2026 the record of slow calls on a running server named the saving of these counts among the calls that held it up several times on one day, up to about a second each time, because every single tool call of every session wrote the file at once.
- **Smallest change:** Counts change in memory and share one write a minute. The writing happens beside the server.
- **Left out on purpose:** A finished reflection and a changed threshold are still written at once, because they are rare and must not be lost. The file, its place and its fields stay as they are. The end of the server needs no new step.

### Summary of the change

Counts change in memory and share one write a minute. The writing happens beside the server.

### Decision-point inventory

- No permission is touched. The counts only suggest a time for a reflection; the agent decides.
- A write that fails is logged, keeps its mark as unsaved and is tried again a minute later. If the process is killed or crashes, the counts of up to the last minute are lost, and more if the disk refuses writes for longer. A reflection may then be suggested a few tool calls later.
- The count in memory is always current. Only somebody who reads the file directly can see a count that is up to a minute old.

### 1. Over-block

The count in memory is always current. Only somebody who reads the file directly can see a count that is up to a minute old.

### 2. Under-block

A write that fails is logged, keeps its mark as unsaved and is tried again a minute later. If the process is killed or crashes, the counts of up to the last minute are lost, and more if the disk refuses writes for longer. A reflection may then be suggested a few tool calls later.

### 3. Level-of-abstraction fit

Simplest sound route: In the counter itself, which is the only writer of the file.

### Framework generality

The counts come from every kind of session through the same two calls.

### 4. Signal and authority

No permission is touched. The counts only suggest a time for a reflection; the agent decides. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Only one background write runs at a time. A reflection saved meanwhile is newer, so the older values are skipped. The last step, giving the finished file its name, still happens on the server. It can be slow too when the disk is busy, and it now happens at most once a minute instead of once for every tool call. At a normal stop the counts that still wait are written by the process itself.

### 6. External surfaces

Whoever uses the agent. The answers are the same, they only come sooner in such a moment.

### 7. Multi-machine posture

machine-local BY DESIGN: the counts say how much work the sessions on this computer have done since the last reflection there. Each computer keeps its own, as before. Nothing is sent or shared.

### 8. Rollback cost

Revert the commit. The file has the same form in both versions. LIVE: on with the installation, which means that there is no switch and no practice period.

### Conclusion

A finished reflection and a changed threshold are still written at once, because they are rare and must not be lost. The file, its place and its fields stay as they are. The end of the server needs no new step. A regression test makes 200 tool calls and counts the writes that hold the server up. The expected count is zero, with one write in the background.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Tool calls and session starts are the only frequent changes of this file, and both now share the write.

### Evidence pointers

tests/unit/ReflectionMetrics.test.ts. A regression test makes 200 tool calls and counts the writes that hold the server up. The expected count is zero, with one write in the background.

### Seen before

On 29 December 2026 the record of slow calls on a running server named the saving of these counts among the calls that held it up several times on one day, up to about a second each time, because every single tool call of every session wrote the file at once.

### Constitution check

The check was run once, on 29 December 2026 at 16:58 Pacific, and it completed: 113 standards, two remarks, both about trying a failed write again every five seconds without a pause that grows.

The interval was changed because of it, from five seconds to one minute. A disk that refuses writes is now asked once a minute, one attempt at a time, and each failure is logged. Before this change the same disk was asked again with every tool call. No growing pause is added: one small write a minute is no burden, and the count is never thrown away.

The one-minute interval is a plain choice and not a limit on anybody: the count in memory is always current, and a reflection is saved at once.

### Second-pass review

**Reviewer:** Codex Builder Two (non-author)

**Verdict:** PASS on the code of the third version, 29 December 2026.

The reviewer returned two versions. In the first, an older background write could replace a reflection that had just been saved, and a failed write was not tried again. In the second, a normal stop during a running background write lost the count that came after it. All three are repaired, and each has a case.

The reviewer notes that the interval is the time in which counts are collected, not a limit for what can be lost, and that the last write at a stop needs a disk that can be written and a normal end of the process.

The reading of the code does not replace the test runs, which are listed on their own. The reviewer ran no tests.

Tier 1. Runtime file: src/monitoring/ReflectionMetrics.ts. Test file: tests/unit/ReflectionMetrics.test.ts.

- **Harm removed.** Whoever writes, opens a page or taps waits as long as the disk needs: on 29 December 2026 the record of slow calls on a running server named the saving of these counts among the calls that held it up several times on one day, up to about a second each time, because every single tool call of every session wrote the file at once.
- **Smallest change.** Counts change in memory and share one write a minute. The writing happens beside the server.
- **Left out on purpose.** A finished reflection and a changed threshold are still written at once, because they are rare and must not be lost. The file, its place and its fields stay as they are. The end of the server needs no new step.
- **Over-block and under-block.** The count in memory is always current. Only somebody who reads the file directly can see a count that is up to a minute old.
- **Failure.** A write that fails is logged, keeps its mark as unsaved and is tried again a minute later. If the process is killed or crashes, the counts of up to the last minute are lost, and more if the disk refuses writes for longer. A reflection may then be suggested a few tool calls later.
- **Does the server wait?** Only one background write runs at a time. A reflection saved meanwhile is newer, so the older values are skipped. The last step, giving the finished file its name, still happens on the server. It can be slow too when the disk is busy, and it now happens at most once a minute instead of once for every tool call. At a normal stop the counts that still wait are written by the process itself.
- **Layer and authority.** No permission is touched. The counts only suggest a time for a reflection; the agent decides. See docs/signal-vs-authority.md.
- **Multi-machine posture.** machine-local BY DESIGN: the counts say how much work the sessions on this computer have done since the last reflection there. Each computer keeps its own, as before. Nothing is sent or shared.
- **External surfaces.** Whoever uses the agent. The answers are the same, they only come sooner in such a moment.
- **Rollback.** Revert the commit. The file has the same form in both versions. LIVE: on with the installation, which means that there is no switch and no practice period.
- LIVE: on with the installation. Afterwards the slow calls of this counter are counted again in the record of slow calls over the same hours.

### Seen before

On 29 December 2026 the record of slow calls on a running server named the saving of these counts among the calls that held it up several times on one day, up to about a second each time, because every single tool call of every session wrote the file at once.

### Constitution check

The check was run once, on 29 December 2026 at 16:58 Pacific, and it completed: 113 standards, two remarks, both about trying a failed write again every five seconds without a pause that grows.

The interval was changed because of it, from five seconds to one minute. A disk that refuses writes is now asked once a minute, one attempt at a time, and each failure is logged. Before this change the same disk was asked again with every tool call. No growing pause is added: one small write a minute is no burden, and the count is never thrown away.

The one-minute interval is a plain choice and not a limit on anybody: the count in memory is always current, and a reflection is saved at once.

### Framework generality

The counts come from every kind of session through the same two calls.

## Member: The undo of a change finds its plan by what the heading means

- **Harm:** When a change does damage, an agent takes it back by the plan in the report of that change. Its instructions told it to read section seven. In reports of several changes that go out together the plan mostly stands under another number, once for each change. The agent would then find no plan and stop, or read the wrong section, just when somebody waits for the repair.
- **Smallest change:** five passages of one instruction text, and the same five in the list the updater already has for exact sentences. No program that searches, no new step in the updater.
- **Left out on purpose:** who authorizes an undo and how, the search for the commit, the checks, the pull request, the merge gate, and the rules against extrapolating and against forcing.

### Summary of the change

The text of the undo skill in init.ts names the plan by its meaning. The updater replaces the five old passages wherever they stand exactly as they were written, by its existing list of sentences.

### Decision-point inventory

Which section of a report is the plan: the agent decides by its meaning, the authorization decides which change. Whether the commit holds more than was authorized: the agent compares, and the person decides.

### 1. Over-block

An undo of one change out of a group that went out as one commit now stops once and asks. Without it the undo would take back work nobody spoke about. Two plans for the same change that say different things now stop the undo by the text itself. Somebody then decides which one is right.

### 2. Under-block

The agent judges what a heading means. The sentence that names file, change and heading shows a wrong choice before anything is undone.

### 3. Level-of-abstraction fit

Simplest sound route: the instruction that contained the number is corrected. The reports keep their form.

### Framework generality

No framework difference. The installed text and its copies for both programs get the same sentences.

### 4. Signal and authority

No new authority. An undo needs the same authorization as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added. The agent that follows the text reads the heading itself.

### 5. Interactions

The tool that writes reports is not changed. The record of which installed text belongs to which copy is renewed by the same step as for the other sentences in the list.

### 6. External surfaces

One sentence to the person who authorized an undo.

### 7. Multi-machine posture

Every machine updates its own copies with the installation. Nothing is sent between machines.

### 8. Rollback cost

Revert the commit. Installed texts keep the new sentences, which also fit the old reports.

### Conclusion

The plan is found in old and new reports, and a wrong choice is seen before it does harm. To be looked at after the installation: the installed text and its copies carry the new sentences on every machine.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It ends with the updater step. Nothing runs on.

### Evidence pointers

tests/unit/init-rollbackFromArtifactSkill.test.ts, tests/fixtures/skills/rollback-from-artifact-v1.md. To be looked at after the installation: the installed text and its copies carry the new sentences on every machine.

### Seen before

- **Searched:** the instruction text, everything that names it, the reports on main, and the ways in which the updater changes an installed instruction text.
- **Found:** the updater has one list of exact old sentences with their new ones, for the installed text and its two copies.
- **Used again:** that list, with one more entry. No second way was built.
- **Differs:** the tool that writes reports already uses a newer number for this section. The undo now reads the meaning, so the next change of numbers does not matter.
- **Honest limit:** this is a text an agent follows. No program proves that it took the right section, therefore it says what it took before it goes on.

### Constitution check

One completed run on the record on 29 December 2026 at 16:19 Pacific, 113 standards, 1 possible point, answered here:

- **Each machine has its own copy of the text (An Instar Agent Is Always a Multi-Machine Entity):** the text is part of the installed program, not a state the machines could disagree about. Every machine writes the same sentences into its copy when it installs the same release, and a second run of that step changes nothing. A machine that installs later has the old text until then: it looks for the old number and stops, as today. An undo itself is one pull request for all machines.

### Second-pass review

**Reviewer:** Claude Builder One (code) and Simplify Instar (the trial and the reports on main), two sessions that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code and on the trial

1. The code reader agreed that the text alone is enough and asked for one sentence: before anything is undone the agent says which file, change and heading it took the plan from. It is in the text and in a case.
2. The code reader checked by program that the old text in the fixture is the text installed so far, that each old passage stands in it exactly once, and that the updated old text equals the new one.
3. Simplify found that several changes often land as one commit, so that the undo of one would take back the others. The text now compares the commit with the authorization and asks before the undo if it holds more.
4. Simplify found reports whose plan is only a labelled line, and reports with a group name that hold one change. The text accepts the label and goes by the content.
5. Known and accepted: a copy in which somebody rewrote one of the five passages gets the other four and keeps its own.
6. At the package check the old text in the fixture held the name of a person. It now holds a mark there, and the test puts in the word that the installed text itself uses; without that word the set-up of the test stops. The code reader read this difference and checked by program that the filled-in text is the old one, byte for byte.
7. The readers ran no tests. The test runs are listed apart.

Tier 1. Runtime file: src/commands/init.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/init-rollbackFromArtifactSkill.test.ts, tests/fixtures/skills/rollback-from-artifact-v1.md.

- **Harm removed.** When a change does damage, an agent takes it back by the plan in the report of that change. Its instructions told it to read section seven. In reports of several changes that go out together the plan mostly stands under another number, once for each change. The agent would then find no plan and stop, or read the wrong section, just when somebody waits for the repair.
- **Smallest change.** Five passages of one instruction text, and the same five in the list the updater already has for exact sentences. No program that searches, no new step in the updater.
- **Left out on purpose.** Who authorizes an undo and how, the search for the commit, the checks, the pull request, the merge gate, and the rules against extrapolating and against forcing.
- **Over-block and under-block.** Fewer reports are refused for the number of a heading. A report without a plan is refused as before.
- **Failure.** If the plan is missing, empty or in doubt, nothing is undone and the agent says why. A copy in which somebody rewrote one of the five passages gets the other four and keeps its own; the updater notes it.
- **Does the server wait?** Nobody waits. The updater reads three small files once.
- **Layer and authority.** No new authority. An undo needs the same authorization as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine updates its own copies with the installation. Nothing is sent between machines.
- **External surfaces.** One sentence to the person who authorized an undo.
- **Rollback.** Revert the commit. Installed texts keep the new sentences, which also fit the old reports.
- LIVE: on with the installation

### Seen before

- **Searched:** the instruction text, everything that names it, the reports on main, and the ways in which the updater changes an installed instruction text.
- **Found:** the updater has one list of exact old sentences with their new ones, for the installed text and its two copies.
- **Used again:** that list, with one more entry. No second way was built.
- **Differs:** the tool that writes reports already uses a newer number for this section. The undo now reads the meaning, so the next change of numbers does not matter.
- **Honest limit:** this is a text an agent follows. No program proves that it took the right section, therefore it says what it took before it goes on.

### Constitution check

One completed run on the record on 29 December 2026 at 16:19 Pacific, 113 standards, 1 possible point, answered here:

- **Each machine has its own copy of the text (An Instar Agent Is Always a Multi-Machine Entity):** the text is part of the installed program, not a state the machines could disagree about. Every machine writes the same sentences into its copy when it installs the same release, and a second run of that step changes nothing. A machine that installs later has the old text until then: it looks for the old number and stops, as today. An undo itself is one pull request for all machines.

### Framework generality

No framework difference. The installed text and its copies for both programs get the same sentences.
