# Side-Effects Review — Group: an unchanged list is not sent again, and the forecast check is steady on all machines

**Version / slug:** `group-lists-sent-once-and-steady-forecast-check`

**Change class:** correction — corrects: observed: on 28 December 2026 a machine fetched the same list of topics whole again and again from another one although nothing in it had changed, and on 28 December 2026 the usage forecast gave two different numbers of checked weeks at two looks, although no week had ended in between — surface: the signed reading of lists between machines, and the line on the page with the usage forecast that says how often the range held

1. **Harm, one per member:** (1) The machines of one agent send each other whole lists that did not change. Counted on one machine on 28 December 2026: about 41 MB an hour for this kind of reading, two thirds of it for an archive that had not changed since the day before. (2) The page with the usage forecast says how often its range has held in the weeks that are over. With several computers this number jumped from one look to the next, although no week had ended in between. A person who reads it cannot know which number is right.
2. **Smallest change:** (1) One more field in the question that exists, one short form of the answer that exists, and the last answers kept in memory. LIVE: on with the installation, between two machines that both have it. (2) For each login the view over all computers takes this check from the computer that has the most checked weeks, and names it. LIVE: on with the installation.
3. **Left out:** (1) A list that changes with every reading still comes whole. The settings of the topics go another way and are not touched, and neither is anything that decides which machine leads. (2) The usage, the forecast, the pace and the freshness still come from the newest reading. How a week is checked stays the same.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A list that did not change costs one short line between two machines | group-lists-sent-once-and-steady-forecast-check.md | upgrades/side-effects/lists-sent-once-and-steady-forecast-check.eli16.md |
| The line that says how often the usage forecast held shows one steady number | group-lists-sent-once-and-steady-forecast-check.md | upgrades/side-effects/lists-sent-once-and-steady-forecast-check.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps the machines of an agent from sending an unchanged list again, and one shows the same check of the usage forecast on every machine, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the unchanged list a revert does. For the check of the forecast a revert does.

## Side-effects questions

1. **Over-block:** An answer with the wrong shape is refused; that machine then counts as one that did not answer, and the kept list is thrown away. None: the check is shown to people and decides nothing.
2. **Under-block:** A machine without this change gets and sends whole lists, as before. If the computer with the longest history does not answer, the count is smaller and another computer is named.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; the question and the answer are signed as before. None is added. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. What is held in memory stays bounded; the answer that was used longest ago goes first, and a restart on either side asks anew. With two equally long histories the computer that read last answers, as before.
6. **External surfaces:** One more field in the signed question and a short form of the signed answer between the machines of one agent; The answer of the usage forecast has one new field, the name of the computer of the second check, only when it is another one.
7. **Multi-machine posture:** This is the point of the change: two machines compare a mark before a list is sent whole. This is the point of the change: whichever computer is asked, the answer is the same as long as the same computers answer.
8. **Rollback cost:** revert the commit, or one member's files. Whole lists are sent again each time; nothing is stored on disk. The check of the computer that read last comes back; nothing is stored.

## Framework generality

The lists between machines are the same for every engine. The check covers the weeks of Claude and Codex in the same way.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The unchanged list, joined with main, on 28 December 2026: without the change but with the new tests exactly the eleven planned cases of 320 fail. With it all 25942 cases that ran in 635 files pass; 13 more are switched off on main too.
- The check of the forecast, joined with main, on 28 December 2026: exactly the one planned case of 56 fails without the change. With it all 1648 cases of 110 files pass, none skipped.

## 6b. Operator-surface quality

No page changes for this part. The page looks the same; one number is steady.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats more often; each round sends less. Nothing repeats; the forecast is read as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The signed reading existed; it did not know what the other side holds already. The summary of every computer held the checked weeks; the wrong one was taken.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the unchanged list; one run for the check of the forecast), every run completed; every point is answered in the member's record: One completed run for the unchanged list on 28 December 2026 with three points, all are answered in its record, One completed run for the check of the forecast on 28 December 2026 with three points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An unchanged list is not sent again

- **Harm:** machines of one agent send each other whole lists that did not change. Counted on one machine on 28 December 2026: about 41 MB an hour for this kind of reading, two thirds of it for an archive that had not changed since the day before, and a fifth for the list of topics.
- **Smallest change:** one more field in the question that exists, one short form of the answer that exists, and the last answers kept in memory. No new address, setting, file, timer or program.
- **Left out on purpose:** a list that changes with every reading still comes whole. The settings of the topics are exchanged on another way and are not touched, and neither is anything that decides which machine leads.

### Summary of the change

signedPoolRouteGet keeps the last whole answers in memory and sends the mark of the one it holds. createPoolRouteGetHandler makes the mark over the cleaned text and answers with it when it is equal. server.ts passes the field on in both directions.

### Decision-point inventory

Whether a kept answer is used: only when the asked machine has just answered with exactly the mark that was sent. Whether an answer may be kept at all: not when it depends on the asking machine or carries a one-time value.

### 1. Over-block

A list whose text differs in one letter is sent whole, even if nobody would see the difference. That costs what it cost before.

### 2. Under-block

Two different texts with the same checksum would be taken for the same. With SHA-256 this is not a case that is reckoned with.

### 3. Level-of-abstraction fit

Simplest sound route: both ends of this reading go through one function each, so every list of this kind gets it without a change of its own.

### Framework generality

When an agent runs on several machines, each machine asks the others for their lists, for example of topics, conversations and jobs, and shows them together. The question and the answer go over a signed connection.

### 4. Signal and authority

It gives no new authority. Which lists may be read, by whom and in which form stays as it was, and both sides check it as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Changes that add a list to this kind of reading get the short answer by themselves; one that decides by the asking machine must be named in SENDER_ROUTES, as before. A list that is close to the largest allowed answer keeps its limit.

### 6. External surfaces

One optional field in one signed question between machines of the same agent, and one short form of its answer.

### 7. Multi-machine posture

Each machine keeps what it has read itself, in memory only. An older machine that is asked does not know the mark and sends the whole list as before; an older machine that asks sends no mark and gets the whole list. The order of the updates does not matter.

### 8. Rollback cost

Reverting the commit brings back whole answers. Nothing is stored on disk, so nothing is left over, and machines with and without it understand each other.

### Conclusion

The same lists arrive as before, and an unchanged one costs one short line. To be looked at after the installation: megabytes an hour for this kind of reading between the same two machines, compared with 41.4 MB an hour, counted over twelve minutes on the morning of 28 December 2026, two days after the installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A kept answer goes when a new one replaces it, when memory is needed, when a wrong answer comes, or with the end of the program. After a reading that failed on the way it can stay until then.

### Evidence pointers

tests/unit/pool-route-get.test.ts, tests/integration/pool-route-get-signed.test.ts, tests/integration/pool-views-signed.test.ts. To be looked at after the installation: megabytes an hour for this kind of reading between the same two machines, compared with 41.4 MB an hour, counted over twelve minutes on the morning of 28 December 2026, two days after the installation.

### Seen before

- **Nothing looks different.** A page that reads such a list gets exactly the same text as before.
- **The mark** is a checksum of the text of the last answer for exactly this list from exactly this machine. The asker sends it along; if the answer would be the same text, only the mark comes back.
- **Made after the cleaning:** passwords and the like are taken out first, and the mark is made over what is left. So it does not tell that something hidden has changed.
- **A machine that does not answer stays a machine that did not answer.** The kept list is never shown in its place.
- **Kept apart:** each machine, each list and each reader has an own kept answer.
- **Not kept at all:** the state of the passkeys, which depends on who asks, and every reading with a one-time value.
- **An answer with both a mark and a text is refused,** whatever the mark says.
- **Memory:** at most 32 MiB of kept text, the one used longest ago goes first. One full round of the largest lists of three machines, about 21 MB, fits, so they do not push each other out. The addresses of the lists, with the words of a search in them, are not in that count.
- **How often it helps, measured on a busy machine on 28 December 2026,** eight comparisons 33 seconds apart: the list of topics was the same to the letter eight times, the list of conversations six times, the list of jobs twice.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **The addresses of the lists are outside the 32 MiB.** They are bounded in another way. An answer under 1 KiB is not kept at all, so many searches with tiny answers keep nothing. At most 32768 answers can therefore be held, and the receiving side refuses an address above 2048 characters. Even the worst case, every answer just above 1 KiB with the longest address, stays under 70 MB, and it goes with the end of the program.
- **Why 32 MiB and not a size that adapts.** The number is eight times the largest single answer that is allowed. One full round of the largest lists of three machines, counted at about 21 MB, fits. On a larger installation the answers used longest ago go first, and such a list comes whole, as it does today. That costs traffic and never a wrong list. A size that adapts would be one more rule to keep right, for a saving nobody has measured yet.
- **The saving is looked at two days after the installation.** Only a running installation can show it. The number before the change is written down here with its way of counting, and the session that measured it has a dated reminder to count again in the same way.

### Second-pass review

**Reviewer:** echo-machine-stewardship, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading, without running tests; read on 1e7f410201c7ef7ee06ce317bb98ef76f25a4ecd

- "Same" counts only when the asker holds an answer and exactly its mark comes back with status 200. In every other case without a text the machine counts as failed, as before.
- A silent or refusing machine never gets the held list in its place, and a wrong answer throws the held one away.
- The mark is made over the cleaned text. Reader and machine are in the key; the read that decides by the asking machine and one-time reads are left out. Older and newer machines understand each other both ways.
- The second reader, echo-identity-and-security-levels, approves the added field for the paths held and gives CODE PASS on the same head by reading. Its one correction is in: an answer that carries both the mark and a text is refused, also when nothing was held.
- The bound was raised from 16 to 32 MiB after the reviewer's own count of what three machines send in one round; a case with these sizes is in.

Tier 1. Runtime file: src/core/poolRouteGet.ts, src/server/poolPeerFetch.ts, src/core/MeshRpc.ts, src/commands/server.ts. Test file: tests/unit/pool-route-get.test.ts, tests/integration/pool-route-get-signed.test.ts, tests/integration/pool-views-signed.test.ts.

- **Harm removed.** Machines of one agent send each other whole lists that did not change. Counted on one machine on 28 December 2026: about 41 MB an hour for this kind of reading, two thirds of it for an archive that had not changed since the day before, and a fifth for the list of topics.
- **Smallest change.** One more field in the question that exists, one short form of the answer that exists, and the last answers kept in memory. No new address, setting, file, timer or program.
- **Left out on purpose.** A list that changes with every reading still comes whole. The settings of the topics are exchanged on another way and are not touched, and neither is anything that decides which machine leads.
- **Over-block and under-block.** Over-block and under-block: when an answer counts as the same.
- **Failure.** If the mark is missing, broken or for another text, the whole list comes. If the answer has the wrong shape, that machine counts as one that did not answer, and the kept text is thrown away.
- **Does the server wait?** Nobody waits longer. The machine that answers reads its list as before and compares one mark. No model is asked.
- **Layer and authority.** It gives no new authority. Which lists may be read, by whom and in which form stays as it was, and both sides check it as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps what it has read itself, in memory only. An older machine that is asked does not know the mark and sends the whole list as before; an older machine that asks sends no mark and gets the whole list. The order of the updates does not matter.
- **External surfaces.** One optional field in one signed question between machines of the same agent, and one short form of its answer.
- **Rollback.** Reverting the commit brings back whole answers. Nothing is stored on disk, so nothing is left over, and machines with and without it understand each other.
- LIVE: on with the installation

### Seen before

- **Nothing looks different.** A page that reads such a list gets exactly the same text as before.
- **The mark** is a checksum of the text of the last answer for exactly this list from exactly this machine. The asker sends it along; if the answer would be the same text, only the mark comes back.
- **Made after the cleaning:** passwords and the like are taken out first, and the mark is made over what is left. So it does not tell that something hidden has changed.
- **A machine that does not answer stays a machine that did not answer.** The kept list is never shown in its place.
- **Kept apart:** each machine, each list and each reader has an own kept answer.
- **Not kept at all:** the state of the passkeys, which depends on who asks, and every reading with a one-time value.
- **An answer with both a mark and a text is refused,** whatever the mark says.
- **Memory:** at most 32 MiB of kept text, the one used longest ago goes first. One full round of the largest lists of three machines, about 21 MB, fits, so they do not push each other out. The addresses of the lists, with the words of a search in them, are not in that count.
- **How often it helps, measured on a busy machine on 28 December 2026,** eight comparisons 33 seconds apart: the list of topics was the same to the letter eight times, the list of conversations six times, the list of jobs twice.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **The addresses of the lists are outside the 32 MiB.** They are bounded in another way. An answer under 1 KiB is not kept at all, so many searches with tiny answers keep nothing. At most 32768 answers can therefore be held, and the receiving side refuses an address above 2048 characters. Even the worst case, every answer just above 1 KiB with the longest address, stays under 70 MB, and it goes with the end of the program.
- **Why 32 MiB and not a size that adapts.** The number is eight times the largest single answer that is allowed. One full round of the largest lists of three machines, counted at about 21 MB, fits. On a larger installation the answers used longest ago go first, and such a list comes whole, as it does today. That costs traffic and never a wrong list. A size that adapts would be one more rule to keep right, for a saving nobody has measured yet.
- **The saving is looked at two days after the installation.** Only a running installation can show it. The number before the change is written down here with its way of counting, and the session that measured it has a dated reminder to count again in the same way.

### Framework generality

When an agent runs on several machines, each machine asks the others for their lists, for example of topics, conversations and jobs, and shows them together. The question and the answer go over a signed connection.

## Member: The check of the usage forecast stays the same on every computer

- **Harm:** The page with the usage forecast says how often its range has held in the weeks that are over. With several machines this number jumped from one look to the next, although no week had ended in between. A person who reads it cannot know which number is right, and trusts the forecast less.
- **Smallest change:** For each login the view over all machines now takes this check from the machine that has the most checked weeks, and names that machine. Before, it took the check from the machine that had read the usage last.
- **Left out on purpose:** The usage, the forecast, the pace and the freshness still come from the newest reading. How a week is checked stays the same. The weeks of several machines are not joined into one list.

### Summary of the change

MergedLogin carries calibrationFrom, the summary with the most scored weekly cycles. poolCalibration, the calibration of each account on the page and the number of replayed resets read it. Everything else reads the chosen summary as before.

### Decision-point inventory

What if two machines have the same number of checked weeks? Then the machine that was chosen for the reading counts, as before. Can the number still change? Yes, when a week ends or when a machine does not answer; the name beside it then shows which machine it comes from. Why not add up all machines? They mostly saw the same weeks, and those would count twice.

### 1. Over-block

None. The change only chooses which record is shown.

### 2. Under-block

Weeks that only the machine with the shorter history has seen are not counted. With two equally long histories the machine that read last answers, as before; they usually saw the same weeks.

### 3. Level-of-abstraction fit

Simplest sound route: The place where the readings of several machines become one login.

### Framework generality

It holds for Claude and Codex logins alike.

### 4. Signal and authority

None is added. The check is shown to people and decides nothing. It only takes away the word provisional from an outlook once one week has been checked, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The outlook of a provider is called provisional until one week has been checked. It now sees the weeks of the longest history, so the word cannot come back when another machine reads last.

### 6. External surfaces

The answer of the usage forecast has one new field, the machine of the Fable check, and only when it is another one than for the week. The page looks the same.

### 7. Multi-machine posture

This is the point of the change. Whichever machine is asked, and whichever has read last, the answer is the same as long as the same machines answer. If the machine with the longest history does not answer, the next longest counts, and its name says so.

### 8. Rollback cost

Reverting brings back the check of the machine that read last. Nothing is stored and nothing has to be cleaned up.

### Conclusion

The use comes from the newest reading, the self-check from the longest history. To be looked at after the installation: ask the forecast on two machines several times within an hour; the line must be the same each time, with its weeks, its hits and its machine.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats and nothing is stored.

### Evidence pointers

tests/unit/quota-pacing.test.ts. To be looked at after the installation: ask the forecast on two machines several times within an hour; the line must be the same each time, with its weeks, its hits and its machine.

### Seen before

- **Searched:** the place where the machines' readings of one login are brought together, the page that shows the check, and the number of finished weeks that the outlook of a provider uses.
- **Reused:** the summary that every machine sends already; it holds the checked weeks. The list per login already had a field for the machine.
- **Not built:** a joined history of all machines. The longest one holds nearly all weeks already.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **Verify the state, not its symbol.** Right as a limit, and now named in this record: with two equally long histories the machine that read last still answers, as before. Such machines have usually watched the same weeks and agree; when they do not, the name beside the number shows which one spoke. The look after the installation compares the whole line, with the hits and the machine, and not only the number of weeks.
- **Judgment within floors.** The word provisional and its limit of one checked week are part of the approved design and are not touched. This change only sees to it that the week which was checked is not forgotten when another machine reads last.
- **No deferrals.** The look after the installation needs the installed version on two machines. It is written down as a task of the builder; the case with two machines shows the behaviour before.

### Second-pass review

**Reviewer:** Codex Builder One, a session that did not write the change, read the difference and its tests on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head ecf25d914be170e05947c4666f82da43668430c6.

1. The check and the machine it is named after come from the same choice, so a number is never shown beside the name of another machine. Checked.
2. The separate machine for the Fable check is named only when it is another one than for the week. Checked.
3. The new case checks the page, the named machine and the word provisional. Checked.
4. The reader read the source and ran no tests; the test lists have been run since and are green.

Tier 1. Runtime file: src/monitoring/quotaPacing.ts, docs/specs/quota-pacing-forecast.md, docs/specs/quota-pacing-forecast.eli16.md. Test file: tests/unit/quota-pacing.test.ts.

- **Harm removed.** The page with the usage forecast says how often its range has held in the weeks that are over. With several machines this number jumped from one look to the next, although no week had ended in between. A person who reads it cannot know which number is right, and trusts the forecast less.
- **Smallest change.** For each login the view over all machines now takes this check from the machine that has the most checked weeks, and names that machine. Before, it took the check from the machine that had read the usage last.
- **Left out on purpose.** The usage, the forecast, the pace and the freshness still come from the newest reading. How a week is checked stays the same. The weeks of several machines are not joined into one list.
- **Over-block and under-block.** Which machine's history answers how often the forecast held.
- **Failure.** If the machine with the longest history does not answer, the count is smaller and another machine is named. That is the same as today and can now be seen.
- **Does the server wait?** None. Nothing is read or asked in addition.
- **Layer and authority.** None is added. The check is shown to people and decides nothing. It only takes away the word provisional from an outlook once one week has been checked, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is the point of the change. Whichever machine is asked, and whichever has read last, the answer is the same as long as the same machines answer. If the machine with the longest history does not answer, the next longest counts, and its name says so.
- **External surfaces.** The answer of the usage forecast has one new field, the machine of the Fable check, and only when it is another one than for the week. The page looks the same.
- **Rollback.** Reverting brings back the check of the machine that read last. Nothing is stored and nothing has to be cleaned up.
- LIVE: on with the installation

### Seen before

- **Searched:** the place where the machines' readings of one login are brought together, the page that shows the check, and the number of finished weeks that the outlook of a provider uses.
- **Reused:** the summary that every machine sends already; it holds the checked weeks. The list per login already had a field for the machine.
- **Not built:** a joined history of all machines. The longest one holds nearly all weeks already.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **Verify the state, not its symbol.** Right as a limit, and now named in this record: with two equally long histories the machine that read last still answers, as before. Such machines have usually watched the same weeks and agree; when they do not, the name beside the number shows which one spoke. The look after the installation compares the whole line, with the hits and the machine, and not only the number of weeks.
- **Judgment within floors.** The word provisional and its limit of one checked week are part of the approved design and are not touched. This change only sees to it that the week which was checked is not forgotten when another machine reads last.
- **No deferrals.** The look after the installation needs the installed version on two machines. It is written down as a task of the builder; the case with two machines shows the behaviour before.

### Framework generality

It holds for Claude and Codex logins alike.
