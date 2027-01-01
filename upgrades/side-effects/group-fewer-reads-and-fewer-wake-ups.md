# Side-Effects Review — Group: a summary is read again only after it changed, and unfinished edits keep a local list

**Version / slug:** `group-fewer-reads-and-fewer-wake-ups`

**Change class:** correction — corrects: observed: Looking at the Work page held up the whole server, because it read the summaries of all conversations from disk again at each look.; Turning off the message reader stopped the saved list as well. — surface: the Work page and OrphanedWorkSentinel

1. **Harm, one per member:** (1) Each look at the Work page read every summary again, twice for each row. While the disk was busy that held up the whole server, so other pages and answers waited too. (2) A cleanup process needed the saved list of unfinished edits, and keeping that list current meant waking another session with a message.
2. **Smallest change:** (1) The store uses the memory it already has for its lists also for a single summary, and remembers the names in a folder while the folder is unchanged. Two questions about one row in the same moment get one answer. LIVE: the pauses at the Work page are counted for one day before and one day after the installation. (2) The existing setting for the reader can now also choose the local list alone. A failed write is reported and tried again, and a folder that cannot be read is told apart from one that is gone. LIVE: off by default; chosen only after the cleanup process has shown that it reads the list.
3. **Left out:** (1) The page itself and what it shows. The checks of project folders on the same page also wait for the disk, though far less; they have their own owner. (2) The default settings and the delivery to named sessions. The scan cannot remove project files.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The Work page reads a summary again only after it has changed | group-fewer-reads-and-fewer-wake-ups.md | upgrades/side-effects/fewer-reads-and-fewer-wake-ups.eli16.md |
| Keep a local list of unfinished edits without waking a session | group-fewer-reads-and-fewer-wake-ups.md | upgrades/side-effects/fewer-reads-and-fewer-wake-ups.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each stops work that nobody needs, a second read or a message to a sleeping session, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the summaries no setting is added. The existing setting for the reader accepts one more value, `file-only`; it is not chosen anywhere by default.

## Side-effects questions

1. **Over-block:** None. Nothing is refused that was allowed before. After a crash a damaged last entry can pause the cleanup until the next finding is saved, which repairs it.
2. **Under-block:** A change made in place by another program, with the same length and within the same step of the clock of the file system, can be missed until the next change. Instar does not write that way. A computer without a working reader of the list could leave an edit unnoticed, so the choice has to be made by hand.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may see a conversation is asked at every look, as before, and is not remembered. The choice of a destination gives no right to delete a copy. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The lists of the same store share the memory and its limit; writing and removing drop the remembered file. The scan writes the list, and the cleanup process checks it before it removes a copy.
6. **External surfaces:** None for the summaries; The status of the scan reports a failed local write.
7. **Multi-machine posture:** The memory belongs to the running program and to the files on its own disk. The list and its reader belong to one computer.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the page reads every summary at every look again. Nothing is stored. After a revert the list needs a named reader again. The list that exists stays.

## Framework generality

The summaries are read the same way whichever engine wrote them. The scan looks at local copies of the work whichever engine made them.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the three new cases fail. With it all tests of the 369 named files that reach the change pass on Linux, and the files that need a Mac pass there. The gain in time is not measured yet.
- Without the change exactly the nine planned cases of 29 fail. With it all 41535 cases of the 1848 named files pass; 22 more are switched off in main itself.

## 6b. Operator-surface quality

The Work page looks the same. No page for unfinished edits changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The store adds no job; it remembers only what a look has read. The scan keeps its hourly rhythm, and a failed write ends the batch until the next scan.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The Work page reads a summary again only after it has changed: 2026-12-24 #5132 "An unchanged transcript folder is not listed again"; 2026-12-24 #5148 "A starting session no longer makes the server wait for the disk"; 2026-12-24 #5148 "Group: a starting session no longer makes the server wait for the disk".
  - Keep a local list of unfinished edits without waking a session: Earlier landed changes: none near. Words searched: waking, unfinished, scanner, edits, cleanup, scan, unsuccessful, confers.
- **Differs:** The lists of the store had this memory already; a single summary did not use it. The scan recorded a finding only after a session had accepted the report.

## Constitution check

Checked for each change by 31 December 2026 (one check for the summaries; one check for the local list), every run completed; every point is answered in the member's record: One completed check for the summaries with five remarks, all answered in the record, One completed check for the local list with four questions, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The Work page reads a summary again only after it has changed

### Three questions

1. **Harm removed, and how often:** each look at the Work page reads the summaries of all conversations from disk again, twice for each row. While the disk is busy that holds up the whole server, so every other page and answer waits too. It was seen many times within one day.
2. **Smallest change:** the store of summaries uses the memory it already has for its lists also when it opens a single summary, and it remembers which summaries a folder holds as long as the folder is unchanged. Two questions about one row in the same moment get one answer.
3. **Left out on purpose:** the page itself and what it shows. The checks of project folders on the same page also wait for the disk, though far less; they have their own owner.

### What is known and what is inferred

- The first look after a restart reads everything once, as today.
- A look still asks the disk for the state of each folder and file. That is much less work than reading them, but it is not nothing.
- A file that another program changes in place, to the same length and within the same step of the clock of the file system, would show only after its next change. The writes of Instar itself do not work that way: they put a new file in place and drop the remembered one.
- A folder that changed in the last five seconds is listed at every look.
- The memory for names counts folders and not names. A folder holds the summaries of one conversation, and a name is short; a very large folder would still take its place in full.
- The tests count reads. They do not measure a pause; that is counted from the record of slow calls over one day before and one day after the installation.

### What changes

- **`src/monitoring/contextLayers/LayerStore.ts`, one summary:** opening it goes through the memory that the lists of this store use since an earlier change. That memory compares the device, the file number, the size and both times of the file, holds a limited amount and gives each caller an own copy.
- **The same file, the names in a folder:** they are remembered with the device, the number and both times of the folder. The state is taken before and after the listing, and only two equal states are kept.
- **`src/monitoring/contextLayers/chunkLookup.ts` and `src/server/routes.ts`:** the page asks for the work of a conversation twice for each row. Both questions in one turn of the program get one answer. It is thrown away when the turn ends, so the next request asks anew.

A summary that is new, changed, torn or removed shows at the next look, as before. Who may see a conversation is asked at every look, as before.

### 1. Over-block

None. Nothing is refused that was allowed before.

### 2. Under-block

A change made in place by another program, with the same length and within the same step of the clock of the file system, can be missed until the next change. Instar does not write that way.

### 3. Level-of-abstraction fit

In the store, where every reader of a summary gains from it, and not in the page.

### 4. Signal vs authority compliance

No permission is touched. The question who may see a conversation stays in front of the store and is not remembered beyond one request.

### 4b. Judgment-point check

None. Two limits are fixed. Five seconds: file systems tell time in steps, on some of them of two seconds, and a second write within one step would not show; the measure is the longest step plus a margin for a clock that is set a little during the look. The margin is chosen, not measured; if it is too long, a folder is listed as today, and nothing wrong is shown. Five hundred folders: a bound for the memory, also chosen and not measured; the folder that was remembered first goes, and it is only listed again, as today.

### 5. Interactions

- **The lists of the same store** share the memory and its limit.
- **Writing and removing:** both drop the remembered file, and both move the time of the folder.
- **The other readers of a summary** get an own copy as before and may change it.
- **The short time for which the page keeps its answer** stays as it is.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

The Work page asks far less of the disk. Whether it opens sooner is counted after the installation.

### Self-action
none. Nothing runs on its own.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Verify the State, Not Its Symbol: what is remembered counts only while the file or folder still shows the same state, and that is looked at every time. Required outcome: a look at unchanged summaries opens no file and lists no folder. Failure prevented: a page that holds up the server. Guard: a failed read is never remembered, and a folder that has just changed is always listed.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local. The memory belongs to the running program and to the files on its own disk. Reason: the times and numbers of files mean something only on the computer that holds them.

### Team posture
Who may see: unchanged, asked at every look. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored. The memory ends with the program.

### Seen before

- **Searched:** earlier changes to the Work page, to the summaries of conversations and to pauses of the server
- **Nearest record:** the landed changes #5377 and #5750
- **Found:** #5377 built the line that says what a conversation last worked on, and #5750 stopped another check from opening every file at each look
- **Differs:** neither covers how a single summary is opened. This change uses the memory the store has for its lists and keeps the line as it is.

### Constitution check

One run was completed on 31 December 2026, 11:32, with 113 standards checked. Five remarks:

- **Bug-Fix Evidence Bar:** right, and taken. The texts said that the page opens at once and that nothing waits for it. The tests count reads and measure no time. The texts now claim only that, and the time is counted after the installation.
- **Verify the State, Not Its Symbol:** kept. The comparison of a file by device, number, size and both times is the one the lists of this store already use. The one change it can miss is named under the known limits, and Instar does not write that way.
- **Judgment Within Floors, five seconds:** kept. Too long a time costs one listing, as today. Too short a time would show an old list.
- **Judgment Within Floors, five hundred folders, and Bounded Blast Radius:** kept. A folder beyond the limit is listed as today. That the limit counts folders and not names now stands under the known limits.

No line of the program changed after the run.

### Second-pass review

**Reviewer:** App Performance (non-author) read the three files of the program and the cases. CODE PASS (31 December 2026). Two questions were put to the reader: whether a caller of a single summary relies on a fresh object, and whether the remembered names can be old after a removal. Neither was found. One line of a test was changed at the word of the reader: two sentences of the same length, written within one step of the clock of the file system, could have made that case fail by chance on Linux.

## Member: Keep a local list of unfinished edits without waking a session

- **Harm:** A cleanup process needed the saved list of unfinished edits. Keeping that list current required sending a message that woke another session.
- **Smallest change:** Allow the existing reader setting to select local recording. Retry unsuccessful writes and distinguish unreadable copies from folders that have disappeared.
- **Left out on purpose:** Default settings and delivery to named sessions remain in place. The scanner cannot remove project files.

### Summary of the change

Allow the cleanup process to read the existing list directly. Keep older findings in local mode and the existing 72-hour limit on messages.

### Decision-point inventory

A successful write records local delivery. Restarting skips the same local finding. Restoring a named reader still permits the session to receive it.

### 1. Over-block

A damaged final entry can stop cleanup until a new finding is saved. The next append repairs the tail and retains complete records.

### 2. Under-block

A local reader must check list availability, scan success and freshness. A recent scan timestamp alone cannot establish success.

### 3. Level-of-abstraction fit

Simplest sound route: Use the existing list as the local destination. Start with an enabled scanner and a verified cleanup reader. Finish each finding with a recorded signature or a visible write failure. Bound the work with the current batch cap and one scan at a time.

### Framework generality

All session engines share this scanner. The change works on local working copies without a dependency on a particular engine.

### 4. Signal and authority

This option selects a delivery destination. It confers no authority to delete a copy or change an edit. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The scanner records evidence. Responsibility for reviewing edits remains with the existing reader.

### 5. Interactions

The worker evaluates working copies. The server writes the list. The cleanup process checks the list and current evaluations before removing a copy.

### 6. External surfaces

The list stays in state/orphaned-work.jsonl. The existing scan status reports a failed local write. Named readers see unknown counts when Git cannot inspect a folder.

### 7. Multi-machine posture

The list and its reader are local to the machine. Configure a machine only after its cleanup process demonstrates that it reads the list.

### 8. Rollback cost

Restore the previous reader name to resume grouped messages. Keep the existing list.

### Conclusion

An installation with a verified local reader can keep the protection while sending fewer messages. The previous server returned before recording a finding if no session accepted the report. The new option makes a successful local write sufficient.

### Class-Closure Declaration

`unbounded-self-action`: A normal scan attempts a local append only for an unrecorded finding and stops the batch at the first failure. The server starts five minutes after boot and checks hourly without overlapping scans. A successful append removes that signature from the next batch. A persistent failure remains visible in scan status. There is no immediate retry loop.

### Evidence pointers

tests/unit/orphanedWorkGit.test.ts, tests/integration/orphaned-work-routes.test.ts and tests/e2e/orphaned-work-lifecycle.test.ts. The previous server returned before recording a finding if no session accepted the report. The new option makes a successful local write sufficient.

### Seen before

- **Searched:** The scanner, its worker, the delivery path, the saved list and the cleanup process.
- **Found:** The scanner returned before writing when it had no reader. A copy removed between listing and inspection could leave an entry with zero files.

### Constitution check

The December 31 review checked 113 standards and raised four questions.

1. Named sessions retain their existing 72-hour limit to avoid a backlog of old alerts. The local list includes older edits and the status retains every evaluation. The age of an edit never authorizes removal.
2. A failed write restores the previous length immediately. A crash can leave an incomplete tail until a new finding triggers a write. In the meantime a cleanup process must treat a damaged list as unavailable. Cleanup can stay paused indefinitely on a quiet machine. A complete record missing its final line break survives.
3. After a failed append the batch ends. The next attempt uses the ordinary hourly scan. The server permits one scan at a time. A recorded signature stops further attempts for that finding. A persistent failure remains visible.
4. The simplestRobustRoute is an explicit local destination on the existing reader setting. Start only after verifying the local consumer. Finish at a successful append or a visible failure. The scan interval, batch limit and single running scan bound the work.

### Second-pass review

**Reviewer:** Disk Steward independently read the source and tests on December 31, 2026.

**Verdict:** PASS on the revised source. The first review found a partial append could prevent every later write. The revision preserves complete records, repairs a torn final line on the next append and restores the original length on a failed write. The reviewer checked the test cases and the restriction of the additional repository check to local delivery. The reviewer read the changes without running the suite.

After a crash, cleanup may remain paused until a new finding triggers the next append. The reader requires a working list and a recent successful scan.

Disk Steward gave the source verdict for commit 61b8dbaf.

Disk Steward also checked the overview, governing principle and related work in the documentation revision and passed it. The source and tests are unchanged.

Tier 1. Runtime file: src/commands/server.ts, src/monitoring/OrphanedWorkSentinel.ts, src/monitoring/orphanedWorkGit.ts, src/monitoring/agentWorktreeEvaluationJob.ts and src/core/types.ts. Test file: tests/unit/orphanedWorkGit.test.ts, tests/integration/orphaned-work-routes.test.ts and tests/e2e/orphaned-work-lifecycle.test.ts.

- **Harm removed.** A cleanup process needed the saved list of unfinished edits. Keeping that list current required sending a message that woke another session.
- **Smallest change.** Allow the existing reader setting to select local recording. Retry unsuccessful writes and distinguish unreadable copies from folders that have disappeared.
- **Left out on purpose.** Default settings and delivery to named sessions remain in place. The scanner cannot remove project files.
- **Over-block and under-block.** Stopping messages on a machine without a working local reader could leave an edit unnoticed. The setting must be chosen explicitly.
- **Failure.** A failed local append marks the scan unsuccessful and leaves the finding available for retry. A crash can pause cleanup until the next write repairs the incomplete tail.
- **Does the server wait?** The existing scan schedule and per-pass limit remain in effect. No session waits for a new approval.
- **Layer and authority.** This option selects a delivery destination. It confers no authority to delete a copy or change an edit. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The list and its reader are local to the machine. Configure a machine only after its cleanup process demonstrates that it reads the list.
- **External surfaces.** The list stays in state/orphaned-work.jsonl. The existing scan status reports a failed local write. Named readers see unknown counts when Git cannot inspect a folder.
- **Rollback.** Restore the previous reader name to resume grouped messages. Keep the existing list.
- LIVE: off by default. Select file-only only after verifying the local sweep.

### Seen before

- **Searched:** The scanner, its worker, the delivery path, the saved list and the cleanup process.
- **Found:** The scanner returned before writing when it had no reader. A copy removed between listing and inspection could leave an entry with zero files.

### Constitution check

The December 31 review checked 113 standards and raised four questions.

1. Named sessions retain their existing 72-hour limit to avoid a backlog of old alerts. The local list includes older edits and the status retains every evaluation. The age of an edit never authorizes removal.
2. A failed write restores the previous length immediately. A crash can leave an incomplete tail until a new finding triggers a write. In the meantime a cleanup process must treat a damaged list as unavailable. Cleanup can stay paused indefinitely on a quiet machine. A complete record missing its final line break survives.
3. After a failed append the batch ends. The next attempt uses the ordinary hourly scan. The server permits one scan at a time. A recorded signature stops further attempts for that finding. A persistent failure remains visible.
4. The simplestRobustRoute is an explicit local destination on the existing reader setting. Start only after verifying the local consumer. Finish at a successful append or a visible failure. The scan interval, batch limit and single running scan bound the work.

### Framework generality

All session engines share this scanner. The change works on local working copies without a dependency on a particular engine.
