# Side-Effects Review — Group: recent messages are found at once, and a check needs no agent program

**Version / slug:** `group-found-at-once-and-one-check`

**Change class:** correction — corrects: observed: the server stood still for a moment after a message of the owner; and on 29 December 2026 the hourly check of the main line was red for the single reason that its computer has no agent program — surface: reading the messages of a person in a span of days, and one automated check of the work board

1. **Harm, one per member:** (1) After a message of the owner the server looks at what that person wrote in the last two days. To find it, it read every message that person had ever sent, and answered nothing else in that time. (2) One case of the work board check needs an installed agent program. On a computer without one it stopped before it checked anything, and the hourly check of the main line was red. A true fault could have hidden behind that.
2. **Smallest change:** (1) One index on two columns that exist. No row, no answer and no setting changes. LIVE: on with the installation; the index is built once, at the first start. (2) Four lines in one test file give the case a small program of its own.
3. **Left out:** (1) Who asks for these messages and how often, and the reads that use the other indexes. (2) The product, which is right to ask for an agent program, and every assertion of the case.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The messages of a person from a few days are found at once | group-found-at-once-and-one-check.md | upgrades/side-effects/found-at-once-and-one-check.eli16.md |
| The check of the work board brings its own agent program | group-found-at-once-and-one-check.md | upgrades/side-effects/found-at-once-and-one-check.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each removes a wait or a stop that had no use, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the index the way back also drops it. For the test a revert does.

## Side-effects questions

1. **Over-block:** Nothing is refused. Nothing is refused.
2. **Under-block:** Nothing is let through that was not before; the rows are the same. Nothing is let through; every assertion of the case is as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A caller gets the same rows as before. A test gives no right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The writers of the table keep the index up to date by themselves. The other cases of the file write their own settings.
6. **External surfaces:** None; the server answers sooner after a message; None; one test file.
7. **Multi-machine posture:** Every machine builds the index in its own database; nothing goes between machines. The case runs the same on every computer.
8. **Rollback cost:** revert the commit, or one member's files. To take the index back, drop it in the same step with one line at the start of the server: an older version would choose it for the messages of one topic and read more than it needs. For the test nothing is stored.

## Framework generality

The same table is read for every engine. The case names its engine itself.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The index: without the repair but with the new tests, joined with main, on the MacBook Pro on 29 December 2026: 89 of 92 cases of the test file pass and exactly three fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52578825922) on 29 December 2026: all 1093 cases of the 74 named files pass (661 unit, 270 integration, 162 end to end), none skipped.
- The test: without the repair, on GitHub's Linux computers, where no Claude program is installed, on 29 December 2026: 7 of 8 cases of the test file pass and exactly one fails. With the repair, joined with main, on the Mac mini on 29 December 2026: all 256 cases of the 11 named files pass (196 unit, 50 integration, 10 end to end), none skipped.

## 6b. Operator-surface quality

No page changes for the index. No page changes for the test.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The index is built once, at the first start. The test adds no loop.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The table and its other indexes existed; one more is added for this read. The other cases already bring their own settings; this one now does too.

## Constitution check

Checked for each change by 29 December 2026 (one check for the index; one check for the test), every run completed; every point is answered in the member's record: One completed check for the index against 113 standards with two possible points, both answered in its record, One completed check for the test against 113 standards with two possible points, both answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The messages of a person from a few days are found at once

- **Harm:** After a message of the owner the server looks at what that person wrote in the last two days. To find it, it read every message that person had ever sent, one after the other. During that time the server answered nothing else.
- **Smallest change:** one index on two columns that are there already. No row, no answer and no setting changes.
- **Left out on purpose:** who asks for these messages and how often; the index on the person alone, which other reads use; what a person wrote in ONE topic, which stays on the index of the topic.

### Summary of the change

TopicMemory.ts builds the index idx_messages_owner_time on person and time, for rows of a person only. getOwnerMessagesBetween uses it without a change of its text. ownerReplies keeps the index of the topic.

### Decision-point inventory

None. The database chooses a way to the same rows.

### 1. Over-block

Nothing is refused.

### 2. Under-block

Nothing is let through that was not before; the rows are the same.

### 3. Level-of-abstraction fit

Simplest sound route: the table that is read. A memory of the last answer above it would have to be kept right with every new message.

### Framework generality

No framework difference. The same table is read for claude-code, codex-cli, gemini-cli and any other framework.

### 4. Signal and authority

None is added. The rows a caller gets are the same. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment of a model is involved.

### 5. Interactions

The three writers of the table keep the index up to date by themselves. Changing the rows or deleting them needs no change.

### 6. External surfaces

None. The index stands in the database file of the agent.

### 7. Multi-machine posture

Every machine builds the index in its own database at its first start with this version. Nothing goes between machines.

### 8. Rollback cost

Revert the commit and drop the index in the same step, with one line at the start of the server. Only reverting is not enough: the index stays in the file, and an older version without the "+" would then choose it for the messages of one topic. The rows are the same, but that read would pass all messages of the person. A computer that is put back to an older version has this too, until it is updated again.

### Conclusion

The same rows, found directly. To be looked at after the installation: the same read is measured on a running server by the reviewer, who took that over with the reading.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/topic-memory.test.ts. To be looked at after the installation: the same read is measured on a running server by the reviewer, who took that over with the reading.

### Seen before

- **Searched:** all reads of the message table, with and without the new index, by the plan the database chooses.
- **Found:** the read for a span of days used the index on the person alone and then looked at the date of every row.
- **Found beside it:** with the new index the database would also have taken it for what a person wrote in one topic, and gone through their messages of all topics. A "+" before the column in that query keeps the way of today, and a case holds it.
- **Found:** the index needs one place only. It runs at every start, after the older steps, so new and older databases both get it.
- **Honest limit:** the index takes a little space and a little time with every message of a person that is stored. Neither was measured.

### Constitution check

One completed run on the final record on 29 December 2026 at 09:31 Pacific, 113 standards, 2 possible points, all answered here:

- **The look on a running server comes after the installation (No Deferrals):** it cannot come earlier. The same read was measured on this head with the changed class before the seal, by the reviewer and in an own trial. The look after the installation belongs to the reviewer, who named it with the pass, and it is entered in the list of looks of this change.
- **"The index does no harm after an undo" (Side-Effects Review Gate):** right, that sentence was wrong and is changed. After an undo without a further step the older read of one topic could choose the index and take longer, with the same rows. The part on the undo now says that the index is dropped in the same step, and what happens on a computer that is put back to an older version.

### Second-pass review

**Reviewer:** App Performance, a session that did not write the change.

**Verdict:** PASS for the code of the final head, read and measured.

The reviewer had asked for the index in two places and agrees that one is enough: that place runs at every start, for new and for older databases. The "+" in the read for one topic changes no row, only the choice of the index.

The reviewer opened a copy of a large database with the changed class and ran both reads on fresh copies, three times each, before and after in turns. The read for a span of days became much shorter and gave the same rows; the plan names the new index. The read for one topic took as long as before, with the same rows and the same plan. The index was built once and was there after a second start.

The reviewer did not run the test cases, the types or the code rules; they stand in this record. To be looked at after the installation: the same read on a running server, by the reviewer.

Tier 1. Runtime file: src/memory/TopicMemory.ts. Test file: tests/unit/topic-memory.test.ts.

- **Harm removed.** After a message of the owner the server looks at what that person wrote in the last two days. To find it, it read every message that person had ever sent, one after the other. During that time the server answered nothing else.
- **Smallest change.** One index on two columns that are there already. No row, no answer and no setting changes.
- **Left out on purpose.** Who asks for these messages and how often; the index on the person alone, which other reads use; what a person wrote in ONE topic, which stays on the index of the topic.
- **Over-block and under-block.** Over-block: none. Under-block: none. The change decides nothing.
- **Failure.** If the index cannot be built, the database does not open, as with the indexes beside it today.
- **Does the server wait?** Building the index once at the first start. Reads for a span of days become shorter.
- **Layer and authority.** None is added. The rows a caller gets are the same. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine builds the index in its own database at its first start with this version. Nothing goes between machines.
- **External surfaces.** None. The index stands in the database file of the agent.
- **Rollback.** Revert the commit and drop the index in the same step, with one line at the start of the server. Only reverting is not enough: the index stays in the file, and an older version without the "+" would then choose it for the messages of one topic. The rows are the same, but that read would pass all messages of the person. A computer that is put back to an older version has this too, until it is updated again.
- LIVE: on with the installation; the index is built once, at the first start

### Seen before

- **Searched:** all reads of the message table, with and without the new index, by the plan the database chooses.
- **Found:** the read for a span of days used the index on the person alone and then looked at the date of every row.
- **Found beside it:** with the new index the database would also have taken it for what a person wrote in one topic, and gone through their messages of all topics. A "+" before the column in that query keeps the way of today, and a case holds it.
- **Found:** the index needs one place only. It runs at every start, after the older steps, so new and older databases both get it.
- **Honest limit:** the index takes a little space and a little time with every message of a person that is stored. Neither was measured.

### Constitution check

One completed run on the final record on 29 December 2026 at 09:31 Pacific, 113 standards, 2 possible points, all answered here:

- **The look on a running server comes after the installation (No Deferrals):** it cannot come earlier. The same read was measured on this head with the changed class before the seal, by the reviewer and in an own trial. The look after the installation belongs to the reviewer, who named it with the pass, and it is entered in the list of looks of this change.
- **"The index does no harm after an undo" (Side-Effects Review Gate):** right, that sentence was wrong and is changed. After an undo without a further step the older read of one topic could choose the index and take longer, with the same rows. The part on the undo now says that the index is dropped in the same step, and what happens on a computer that is put back to an older version.

### Framework generality

No framework difference. The same table is read for claude-code, codex-cli, gemini-cli and any other framework.

## Member: The check of the work board brings its own agent program

- **Harm:** One case of the work board check calls a command that reads the whole configuration, and that wants an installed agent program. On a computer without one the case stopped before it checked anything. The hourly check of the main line was red for that reason alone, and a true fault could have hidden behind it.
- **Smallest change:** four lines in one test file. The product is not touched.
- **Left out on purpose:** the product, which is right to ask for an agent program; every assertion of the case.

### Summary of the change

The case writes a file "claude" into its own folder and names it as the agent program in the settings of its invented agent.

### Decision-point inventory

None.

### 1. Over-block

Nothing is refused.

### 2. Under-block

Nothing is let through; every assertion of the case is as before.

### 3. Level-of-abstraction fit

Simplest sound route: the test. In the product the question for the agent program is right.

### Framework generality

The case names claude-code itself, whatever framework the computer has.

### 4. Signal and authority

None. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment of a model is involved.

### 5. Interactions

None. The other cases of the file write their own settings.

### 6. External surfaces

None.

### 7. Multi-machine posture

No difference: the case runs the same with and without an agent program on the computer.

### 8. Rollback cost

Revert the commit.

### Conclusion

The check runs on every computer, and a red main line means a fault again. To be looked at after the landing: the next hourly check of the main line at GitHub.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/e2e/work-board-alive.test.ts. To be looked at after the landing: the next hourly check of the main line at GitHub.

### Seen before

- **Searched:** what the command reads, where the configuration looks for the agent program, and which other cases of this file call a command. It is this case only.
- **Found:** the program has only to be there; the case never starts it. So the case writes a small one into its own folder and names it in its own settings.
- **Found:** the settings name the framework too, so that a computer with another one in its environment runs the same case.
- **Honest limit:** the terminal program (tmux) is still taken from the computer. All computers that run these tests have it.

### Constitution check

One completed run on the final record on 29 December 2026 at 09:32 Pacific, 113 standards, 2 possible points, all answered here:

- **"The check runs on every computer" rests on reading alone (Bug-Fix Evidence Bar):** it does not. The part on the evidence names the runs: on a Linux computer without an agent program the case fails on the main line as it stands, and passes three times in a row with this change.
- **The next hourly check of the main line is looked at after the landing (No Deferrals):** that run exists only then. It repeats by itself every hour, and the look is entered in the list of looks of this change. The same computer kind was tried before the seal.

### Second-pass review

**Reviewer:** Claude Builder One, a session that did not write the change.

**Verdict:** PASS for the code of the final head, read as text, without a run of its own.

The case writes its own program "claude", which only ends with 1, into its test folder and names it in its settings. The reviewer checked in the configuration that the framework of the settings is taken first and that a named program that exists is used as it stands. So the case no longer depends on an installed agent program. No assertion is changed and nothing in the source.

Tier 1. Runtime file: none. Test file: tests/e2e/work-board-alive.test.ts.

- **Harm removed.** One case of the work board check calls a command that reads the whole configuration, and that wants an installed agent program. On a computer without one the case stopped before it checked anything. The hourly check of the main line was red for that reason alone, and a true fault could have hidden behind it.
- **Smallest change.** Four lines in one test file. The product is not touched.
- **Left out on purpose.** The product, which is right to ask for an agent program; every assertion of the case.
- **Over-block and under-block.** Over-block: none. Under-block: none.
- **Failure.** If the small program could not be written, the case fails as it would for any other file of its folder.
- **Does the server wait?** None.
- **Layer and authority.** None. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No difference: the case runs the same with and without an agent program on the computer.
- **External surfaces.** None.
- **Rollback.** Revert the commit.
- LIVE: in the tests only; nothing is installed

### Seen before

- **Searched:** what the command reads, where the configuration looks for the agent program, and which other cases of this file call a command. It is this case only.
- **Found:** the program has only to be there; the case never starts it. So the case writes a small one into its own folder and names it in its own settings.
- **Found:** the settings name the framework too, so that a computer with another one in its environment runs the same case.
- **Honest limit:** the terminal program (tmux) is still taken from the computer. All computers that run these tests have it.

### Constitution check

One completed run on the final record on 29 December 2026 at 09:32 Pacific, 113 standards, 2 possible points, all answered here:

- **"The check runs on every computer" rests on reading alone (Bug-Fix Evidence Bar):** it does not. The part on the evidence names the runs: on a Linux computer without an agent program the case fails on the main line as it stands, and passes three times in a row with this change.
- **The next hourly check of the main line is looked at after the landing (No Deferrals):** that run exists only then. It repeats by itself every hour, and the look is entered in the list of looks of this change. The same computer kind was tried before the seal.

### Framework generality

The case names claude-code itself, whatever framework the computer has.
