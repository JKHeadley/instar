# Side-Effects Review — Group: the walk after a start ends, an unchanged transcript folder is not listed again, and no PIN stands in reports

**Version / slug:** `group-start-walk-ends`

**Change class:** correction — corrects: observed: on 2026-12-24 the walk that builds the folder map after a server start gave up after ten minutes without a result, as at all 14 starts in the kept logs, and held the server for 23 and 15 seconds after two starts — surface: a start of the server ends its walk, and the server answers meanwhile

1. **Harm, one per member:** (1) When the dashboard has no PIN, the health check makes one and copied the digits into its report and into the repair history; the text for an update announcement offered the configured PIN as well. Both were read in the code and shown by a failing test on 24 December 2026; no case is known in which somebody else read a PIN there. (2) For every delivered message that a Codex session has not read yet, the server listed the same day folders again every 15 seconds; one of them held 7,700 names. Between 18:28 and 18:33 on 24 December 2026 this was the largest single caller that held one server, 5.7 of 45.5 seconds. (3) After every start the server walked through every other checkout inside the folder of its agent, more than 200 on one machine, gave up after ten minutes and threw the walk away, at all 14 starts in the kept logs. Its folder reads held the server for 23 and 15 seconds after two starts on 24 December 2026.
2. **Smallest change:** one constant sentence replaces the digits, and the announcement text loses its PIN line; the names in a transcript day folder are kept while the time of the folder is the same; and the walk names another checkout without entering it, reads without holding the server, and publishes the map before it clears old entries.
3. **Left out:** a filter that looks for secrets in finished texts, and resetting a PIN; the question every 15 seconds itself, and the search for Claude sessions; and the limit of ten minutes. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Two texts lose a number they never needed; signing in is unchanged | group-start-walk-ends.md | upgrades/side-effects/start-walk-ends.eli16.md |
| A small memory in front of one folder listing; the answers are the same | group-start-walk-ends.md | upgrades/side-effects/start-walk-ends.eli16.md |
| Other checkouts are named, not entered; no blocking folder read | group-start-walk-ends.md | upgrades/side-effects/start-walk-ends.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** two members take blocking folder reads from the server, and one takes a number out of two texts. One test run serves them, and each can be undone alone.
- **What is run:** the own tests of the members, the newer tests that name their files, and the tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing is blocked. The inside of a git submodule is no longer on the folder map.
2. **Under-block:** a large folder without its own .git is still walked. The transcript folder of the present day changes with every new session and is read again then. Old copies of a PIN in reports or backups are not searched for.
3. **Level of abstraction:** the two texts themselves; the time that the disk keeps for a folder; and the sign that git itself uses for a checkout.
4. **Signal vs authority:** no authority is added or moved. See docs/signal-vs-authority.md.
5. **Interactions:** whether a message was read is decided from the same answers as before. The check for outdated map entries reads the published map, as before.
6. **External surfaces:** the health report and the repair history say that a missing PIN was made, without its digits. The routes under /cartographer answer in the same form.
7. **Multi-machine posture:** machine-local by design for the two folder reads: each server reads its own disk and keeps the names in its own memory. The texts are the same on every machine after the update.
8. **Rollback cost:** revert the commit, or one member's files. Nothing has to be migrated.

## Framework generality

The transcript folder is framework-specific by nature: only Codex files its transcripts in day folders; claude-code and gemini-cli are answered as before. The other changes do not depend on the program that runs a session.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added. One walk for each start, as before.

## Tests

- PIN: with the edited tests on the old code one case fails in each of the three groups, the intended one; with the change 26 unit, 23 integration and 10 end to end cases pass.
- Transcript folder: on the old code 34 of 35 cases pass and one fails, the intended one; with the change all 402 cases of 15 files pass, and one more is switched off in main itself, before this change.
- Folder map: on the old code 47 of 51 cases pass and four fail, the intended ones; with the change all 247 cases of 22 files pass.

## 6b. Operator-surface quality

No screen, button or layout changes. The health report has one sentence in place of a sentence with digits.

## 6c. Delight the user

After a restart the agent answers sooner, and its map of the project is up to date again. Whoever writes to a busy Codex session waits less often.

No visible change: no rendered screen differs; two texts do.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer, retry or message; the kept list of folder names has an upper limit of 200 folders.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** three earlier repairs of the walk after a start took pieces of it off the main thread; none asked whether it ever ends.
- **Differs:** this change lets the walk end.

## Constitution check

Checked once for each change on 24 December 2026, every run completed. PIN: no conflict found. Transcript folder: one possible point, the numbers 200 and two seconds; neither refuses anything. Folder map: one possible point, the limit of ten minutes, which exists since before and is not changed.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Reports and announcements no longer hold the dashboard PIN

- **Harm and count:** when the dashboard has no PIN, the health check makes one and copies the digits into its report and into the repair history; the text for an update announcement offers the configured PIN as well. Both were read in the code and shown by a failing test on 24 December 2026; no case is known in which somebody else read a PIN there.
- **Smallest change:** one constant sentence replaces the digits at the two places of the repair, and the announcement text loses its PIN line and the suggestion to name PINs.
- **Left out:** a filter that looks for secrets in finished texts, old copies in backups, and resetting a PIN. The settings field stays, because other programs may pass it.

### Summary of the change

The monitor used to copy a generated PIN into both the check and the correction log. The announcement builder supplied the configured PIN as a suggested detail. Both now omit the digits.

### Decision-point inventory

No new decision is made. The existing missing-PIN check still generates and stores one number.

### 1. Over-block

The dashboard address, report status, repair description and time remain available.

### 1b. Simplest robust route

Use one constant sentence in both repair records and remove the PIN line and suggestion from the announcement. A separate filter would have to recognize secrets after formatting.

### 2. Under-block

This does not scrub arbitrary guide content or archived reports. The next check replaces the on-disk report. The correction log lives in memory.

### 3. Level-of-abstraction fit

The producers know which value is private. Consumers still receive the same report shape.

### 4. Signal vs authority compliance

The monitor reports the same event. No action or access rule has changed.

### 4b. Judgment-point check

The reporting sentence needs no judgment about the reader.

### 5. Interactions

The public configuration field stays compatible. No route, server startup, template, migration or shared fixture changes. The coherence integration suite supplies a real monitor to its test server.

### 6. External surfaces

Both health responses omit the generated number, as does the persisted check. The exported update builder has no known live server caller.

### 6b. Operator-surface quality

The repair remains visible. The notice still has a usable link.

### 6c. Delight the user

No one needs to clear a report or reset a PIN to use the fix.

### 7. Multi-machine posture

Each upgraded machine writes its own reports. No peer interaction changes.

### 8. Rollback cost

A revert restores the previous wording and its disclosure. No state conversion is required.

### Conclusion

Keep the explicit omission at the two sources.

### Evidence pointers

The announcement unit and lifecycle tests check the prompt. The coherence route test checks the immediate response and disk. The authenticated health lifecycle test checks the next report and repair history.

### Class-Closure Declaration

No new self-action, timer or retry is introduced. The only two places in the monitor printing the new number now share one sentence.

`unbounded-self-action`: closure n/a.

### Constitution check

I checked the change against the existing owner-only delivery decision. Both outputs need to describe the action and neither needs the secret. The change removes two disclosures at their source. It adds no permission, detector, destination, spending, storage or operator decision. I found no conflict.

### Framework generality

The health check and the announcement text are the same for claude-code, codex-cli and gemini-cli.

### Seen before

- **Searched:** the two files, their tests, and every place in the program that writes a PIN into a text.
- **Found:** besides these two there are the installer, the change of a PIN, and the delivery of the dashboard link. They hand the PIN over on purpose and stay as they are.
- **Differs:** nothing is built a second time; two copies of the number go away.

### Second-pass review

No Security Stalls independently read the source and tests and confirmed PASS at 7a1a17eaeef1fe7838ae80e10b467eef5a55b144. The reviewer asked for the two upgrade guide runs. The lifecycle assertion that required the PIN has been inverted and reviewed.

**Reviewer:** Echo's session No Security Stalls, not the author. Ladder Operations gives the verdict on this commit with the hand-in.

## Member: An unchanged transcript folder is not listed again

Tier 1. Runtime file: src/messaging/recipientTranscriptRead.ts. Test file: tests/unit/delivered-means-read.test.ts.

- **Harm removed.** For every delivered message that a Codex session has not read yet, the server asks every 15 seconds where the transcript of that session is. Each time it lists up to three day folders in every Codex home, and one such folder held 7,700 names. All of it runs on the only thread of the server. Between 18:28 and 18:33 on 24 December 2026 this was the largest single caller that held the server: 1,390 slow reads, 5.7 of 45.5 seconds. Half an hour earlier it was 4.7 of 58.8 seconds.
- **Smallest change.** The names in a day folder are kept as long as the time of the folder is the same. The time of a folder changes when a file is added or removed, so one look at it replaces reading thousands of names. A folder that changed within the last two seconds is not kept.
- **Left out on purpose.** The same search for Claude sessions, which lists only the home folder; the question every 15 seconds itself; and the reading of the transcript that was found, which stays as it is.
- **Over-block.** Nothing is blocked.
- **Under-block.** The folder of the present day changes with every new session and is read again then.
- **A wrong answer from kept names.** Only names are kept. Which copy is the newest is asked from the disk every time, and a file that is gone is passed over as before. A disk that does not change the time of a folder when a file is added would hide a new transcript; the check then answers that it cannot tell, or reads an older copy. The disks of the supported systems change it.
- **Memory.** At most 200 folders are kept; then the list starts anew. The names of a very full folder take less than one megabyte.
- **Layer and authority.** A memory in front of a read. It decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: the names are kept in the memory of one server about folders on its own disk, and another machine has its own. What is shared between machines is not touched.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the search and of the check, open changes that touch them, and the notes of earlier repairs of server stops.
- **Found:** the check was added so that a message counts as read only when it stands in the transcript, and Codex sessions were added to it later. Its author already kept the search to three day folders for each home, because the whole tree is never to be walked. That the same folders are listed for every waiting message was not looked at.
- **Differs:** the search asks the same folders, but reads the names of an unchanged one only once.

### Constitution check

One run, completed, one possible finding.

- **Judgment Within Floors, 200 folders and two seconds.** Neither number refuses anything. A folder that is not kept is read from the disk as before, with the same answer. The 200 folders are an upper end for the memory: in real use about 27 are asked, and past 200 the list starts anew. The two seconds are longer than the coarsest folder time of the supported disks, so that two changes with the same time cannot hide a file.

### Framework generality

The change is framework-specific by nature: only Codex files its transcripts in day folders. The search for claude-code sessions uses no day folders and is not changed, and for gemini-cli the check answers that it cannot tell, as before.

- **Harm:** for every delivered message that a Codex session has not read yet, the server asks every 15 seconds where the transcript of that session is. Each time it lists up to three day folders in every Codex home, and one such folder held 7,700 names. All of it runs on the only thread of the server. Between 18:28 and 18:33 on 24 December 2026 this was the largest single caller that held the server: 1,390 slow reads, 5.7 of 45.5 seconds. Half an hour earlier it was 4.7 of 58.8 seconds.
- **Smallest change:** the names in a day folder are kept as long as the time of the folder is the same. The time of a folder changes when a file is added or removed, so one look at it replaces reading thousands of names. A folder that changed within the last two seconds is not kept.
- **Left out on purpose:** the same search for Claude sessions, which lists only the home folder; the question every 15 seconds itself; and the reading of the transcript that was found, which stays as it is.

### Summary of the change

The search for a Codex transcript keeps the names of a day folder while the folder does not change. Tier 1, one runtime file, about 22 lines.

### Decision-point inventory

None changed. Whether a message was read, sent again or given up is decided by the same code from the same answers.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

The folder of the present day changes with every new session and is read again then.

### 3. Level-of-abstraction fit

Simplest sound route: the time that the disk itself keeps for a folder, instead of a time limit for kept answers, a watcher on the folders or a second thread. The answers stay the same, so nothing in the handling of messages has to change.

### Framework generality

The change is framework-specific by nature: only Codex files its transcripts in day folders. The search for claude-code sessions uses no day folders and is not changed, and for gemini-cli the check answers that it cannot tell, as before.

### 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The check for unread messages is the only caller. It still asks in the same rhythm and still reads the transcript itself.

### 6. External surfaces

None.

### 7. Multi-machine posture

Machine-local by design: the names are kept in the memory of one server about folders on its own disk, and another machine has its own. What is shared between machines is not touched.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The same answers without reading the same names again. Measured on 24 December 2026 on the real folders of one machine, old and new code in turn, 12 sessions with five questions each. A question took 33 and 40 thousandths of a second before and 1.9 and 1.1 thousandths after. All answers were the same. A second session measured the same evening, on its own: 11.8 thousandths for one look with the listing and 0.14 by the times of the folders, and 6.2, 7.3 and 8.0 seconds in which the server was held by it in three windows of five minutes. How much less the server is held is to be read in its log of blocking calls after the next installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the kept list has an upper limit of 200 folders.

### Evidence pointers

tests/unit/delivered-means-read.test.ts, and the times measured on real folders.

### Seen before

- **Searched:** the history of the search and of the check, open changes that touch them, and the notes of earlier repairs of server stops.
- **Found:** the check was added so that a message counts as read only when it stands in the transcript, and Codex sessions were added to it later. Its author already kept the search to three day folders for each home, because the whole tree is never to be walked. That the same folders are listed for every waiting message was not looked at.
- **Differs:** the search asks the same folders, but reads the names of an unchanged one only once.

### Constitution check

One run, completed, one possible finding.

- **Judgment Within Floors, 200 folders and two seconds.** Neither number refuses anything. A folder that is not kept is read from the disk as before, with the same answer. The 200 folders are an upper end for the memory: in real use about 27 are asked, and past 200 the list starts anew. The two seconds are longer than the coarsest folder time of the supported disks, so that two changes with the same time cannot hide a file.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 24 December 2026. It read the whole difference and the search around it. It ran no types and no tests.

1. The time of the folder is read before the list, so a file that arrives between the two gives another time at the next question, and the folder is listed again.
2. A folder time in the future is never kept. The newest copy still wins by its own time, asked fresh, and a vanished file is passed over as before.
3. The memory is limited to 200 folders; in real use about 27 are asked.
4. It asked that the second new test does not depend on the clock. The test now uses a folder time one minute ahead; nothing else changed after the reading.

## Member: The folder map gets finished after a start

- **Harm:** after every start the server walks through the folder of its agent and builds a map of it. It also walks through every other checkout that lies inside, on one machine more than 200 full copies of the same code. There it gave up after exactly ten minutes and threw the walk away, at all 14 starts in the kept logs, and the last finished map is a month old. The folder reads also hold the only thread of the server: 23 seconds in the first five minutes after one start on 24 December 2026, 15 seconds after the next.
- **Smallest change:** a folder below the root that has its own .git is another checkout and is named in the map, but not entered. The two folder reads of the walk no longer hold the server. The finished map is published before old entries are cleared away, so a long clearing cannot cost the map.
- **Left out on purpose:** the ten minute limit, the node files that are written for each entry, the walk that runs on demand in one piece (it gets only the same rule for other checkouts), and the entries that earlier walks left on one machine, which are removed there by hand.

### Summary of the change

The walk after a start leaves out other checkouts, reads without holding the server, and publishes the map before it clears old entries. Tier 1, one runtime file, about 15 lines.

### Decision-point inventory

One: which folders belong to the map. A folder below the root with its own .git does not.

### 1. Over-block

Nothing is blocked. The inside of a git submodule is no longer on the map; the outer git could not tell the state of its files.

### 2. Under-block

Large folders without their own .git are still walked.

### 3. Level-of-abstraction fit

Simplest sound route: the sign that git itself uses for a checkout, instead of a list of folder names, a longer time limit or a second process. Start: a server start. End: the walk is finished, or ten minutes are over. No list of names has to be kept up.

### Framework generality

The change is framework-agnostic: it reads folders, whatever program runs the sessions and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The check for outdated entries runs after the walk and reads the published map, as before. A request that wants the map while the walk runs gets the same answer as before. The clearing follows the publication, so a reader never sees a map whose entries are gone.

### 6. External surfaces

The routes under /cartographer answer in the same form and show the present folder.

### 7. Multi-machine posture

Machine-local by design: the map describes the folder on this disk, and another machine has its own. What is shared between machines is not touched.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The walk ends and the server goes on working meanwhile. Measured on 24 December 2026 with the new code on the real folder of that agent, by a separate program that wrote to another place. The walk ended after 12.6 seconds, and a second time after 22.7 seconds, with 27,870 entries. The longest hold was 27 thousandths of a second. The old code did not end within ten minutes there. Whether it ends on the running server is to be read in its log after the next installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; one walk per start, as before.

### Evidence pointers

tests/unit/cartographer-tree.test.ts, tests/unit/timed-sync.test.ts, and the walk measured on a real folder.

### Seen before

- **Searched:** the history of the map, open changes that touch it, and the notes of earlier repairs of server stops.
- **Found:** one repair cut the walk into pieces with pauses between them, a second one took the writing of the node files off the main thread, a third one named the two folder reads as slow places. None asked whether the walk ever ends.
- **Differs:** this change lets the walk end, by leaving out what is not part of the project, and takes the last two blocking reads out of it.

### Constitution check

One run, completed, one possible finding.

- **Judgment Within Floors, the limit of ten minutes.** The limit is not new and this change does not touch it. Its harm was that a walk which could never end lost its work. The walk now ends after 13 to 23 seconds on the largest folder we have, so the limit is about 26 times what is needed. It stays as the end of a walk on a disk that does not answer; without it such a walk would never end. A project so large that ten minutes are too short is in no record.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 24 December 2026. It read the whole difference, the rest of the walk, its only caller, the delete helper and every place that names the two traces. It ran no types and no tests.

1. Not entering another checkout is right. The state of a file is read from the outer git, which has no entry for files of a nested checkout, so no written summary that could be kept fresh is lost. The root itself is excepted, so an agent folder that is a worktree is still mapped.
2. Stopping the clearing at the time limit is right. The map is published before it, and the entries of the new map are kept.
3. It checked that the folder for the entries exists before the walk, that the time limit is still asked in the walk and in both writing parts, that a second caller joins the running walk, and that no other source walks this tree.
4. It asked for a sentence on the first start after the update, which is in the record under old entries, and for a note that a spec page still names the two traces, which is there under the list in a test.

Tier 1. Runtime file: src/core/CartographerTree.ts. Test files: tests/unit/cartographer-tree.test.ts, tests/unit/timed-sync.test.ts.

- **Harm removed.** After every start the server walks through the folder of its agent and builds a map of it. It also walks through every other checkout that lies inside, on one machine more than 200 full copies of the same code. There it gave up after exactly ten minutes and threw the walk away, at all 14 starts in the kept logs, and the last finished map is a month old. The folder reads also hold the only thread of the server: 23 seconds in the first five minutes after one start on 24 December 2026, 15 seconds after the next.
- **Smallest change.** A folder below the root that has its own .git is another checkout and is named in the map, but not entered. The two folder reads of the walk no longer hold the server. The finished map is published before old entries are cleared away, so a long clearing cannot cost the map.
- **Left out on purpose.** The ten minute limit, the node files that are written for each entry, the walk that runs on demand in one piece (it gets only the same rule for other checkouts), and the entries that earlier walks left on one machine, which are removed there by hand.
- **Over-block.** Nothing is blocked. A git submodule is no longer entered either. The outer git lists it as one entry and not its files, so the state of those files could not be told from there.
- **Under-block.** Large folders without their own .git, for example build results, are still walked. A project with very many of them may still run out of time.
- **Old entries.** Entries of folders that are no longer on the map are cleared one after the other, as before. The clearing now stops at the same time limit and goes on at the next start. The first start after the update clears the old entries of the other checkouts; that can take several starts, and the map is usable meanwhile, because the map alone says which entries count.
- **A list in a test.** tests/unit/timed-sync.test.ts names the places that are timed because they hold the server. The two reads no longer do, so their line leaves the list. The page docs/specs/timed-sync.md still names them; it is the approved record of what was built then and is not changed here.
- **Layer and authority.** A walk that reads names. It decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: the map describes the folder on this disk, and another machine has its own. What is shared between machines is not touched.
- **External surfaces.** The routes under /cartographer answer in the same form. After the first finished walk they show the present folder and no longer entries from other checkouts.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the map, open changes that touch it, and the notes of earlier repairs of server stops.
- **Found:** one repair cut the walk into pieces with pauses between them, a second one took the writing of the node files off the main thread, a third one named the two folder reads as slow places. None asked whether the walk ever ends.
- **Differs:** this change lets the walk end, by leaving out what is not part of the project, and takes the last two blocking reads out of it.

### Constitution check

One run, completed, one possible finding.

- **Judgment Within Floors, the limit of ten minutes.** The limit is not new and this change does not touch it. Its harm was that a walk which could never end lost its work. The walk now ends after 13 to 23 seconds on the largest folder we have, so the limit is about 26 times what is needed. It stays as the end of a walk on a disk that does not answer; without it such a walk would never end. A project so large that ten minutes are too short is in no record.

### Framework generality

The change is framework-agnostic: it reads folders, whatever program runs the sessions and has no branch on claude-code, codex-cli or gemini-cli.
