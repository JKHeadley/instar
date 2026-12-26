# Side-Effects Review — Group: a relay report, a memory link and a landing no longer stop at half an answer

**Version / slug:** `group-no-half-answers`

**Change class:** correction — corrects: observed: on 25 December 2026 the report said the agent was reachable while two sends failed on a machine without its own connection; on 25 December 2026 the links to facts saved before a compaction held a star instead of the time, and none of them led to a file; four hand-offs in seven days broke off because the one read of the pull request failed — surface: the relay description also says whether the server client of this machine is connected and the section "Pre-Compaction Saves" of the memory index and src/monitoring/greenPrOpenPrList.ts

1. **Harm, one per member:** (1) On 25 December 2026 two messages failed to send on a machine without its own connection. The channel report said "working" and named only another machine. (2) Before a compaction the agent can save facts in small files and list them in its memory index. On 25 December 2026 none of these links in a real index led to a file, although every file was there. A fact whose file could not be written got a link too. (3) In the seven days to 25 December 2026 four finished changes went back to waiting because the one read of the pull request failed. Three landed 71, 103 and 197 seconds later, one was landed by hand. Once the next test run had started on the old main and had to start again.
2. **Smallest change:** (1) One sentence about the own connection of this machine is added when the agent is reachable. (2) The step that writes the file hands back the name it wrote, and the index links exactly this name; a fact that was not saved gets no link. (3) When the read ends with an error, the same read is made a second time at once, while the line still waits for this landing.
3. **Left out:** (1) The report makes no prediction about whether a send will succeed. The warning about what happens if the machine holding the connection goes away stays. (2) The files and their names, the text of a line beside its link, the counts in the audit file, and links written earlier. No index is created where there is none. (3) A pause between the two reads, a third read, and the other reads of the merger. A real failure on a running line has not been seen with the change yet.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One sentence is added when the agent is reachable; the state itself is as before | group-no-half-answers.md | upgrades/side-effects/no-half-answers.eli16.md |
| The index links the name that was written; a fact that was not saved gets no link | group-no-half-answers.md | upgrades/side-effects/no-half-answers.eli16.md |
| One more read at once while the line still waits; if that fails too, everything goes on as before | group-no-half-answers.md | upgrades/side-effects/no-half-answers.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A connected client is no proof that a message arrives; the sentence says only what the client reports. Links written earlier still hold the star; only new ones lead to their files. A failure that lasts longer than both reads still sends the change back to waiting, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The client is read once, only in the branch where the agent is reachable; the other states are unchanged. If nothing was saved, the index is not touched. It is one extra request and never a series; the later offers of the same result and their limits are not touched.
6. **External surfaces:** One more sentence in the channel report that agents read; nothing on the phone; New lines of the memory index carry the real file name; One more request to the code host after a failed one.
7. **Multi-machine posture:** machine-local by design: the relay sentence speaks of this machine, the memory index belongs to the machine that writes it, and only the machine that lands a change asks again.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

No difference: the channel report, the memory index and the landing are the same for an agent on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The relay report: without the repair 16 of 19 cases of the test file pass and exactly three fail; with it, joined with main, all 115 cases of the 11 named files pass (97 unit, 16 integration, 2 end to end), none skipped.
- The links to saved facts: without the repair 18 of 21 cases of the test file pass and exactly three fail; with it, joined with main, all 223 cases of the 13 named files pass (216 unit, 7 integration), none skipped.
- The second read: the old code fails exactly the one new case of 128; with the change, joined with main, 17330 unit, 246 integration and 57 end-to-end cases of 145 files pass; three speech cases were skipped, which need a program that machine lacks.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

A report names both connections, a link leads to its file, and a finished change waits less often.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. A failed read of a pull request at the moment of landing is made once more at once, never a third time.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the relay report, 112 standards, one possible point, and the wording was changed because of it, one for the links to saved facts, 112 standards, three possible points that are answered in its record, one for the second read, 112 standards, four possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The relay report also says whether this machine has its own connection

- **Harm:** On 25 December 2026, two messages failed to send on a machine without its own connection. The channel report said “working” and named only another machine.
- **Smallest change:** Add one sentence about this machine's own connection when the agent is reachable.
- **Left out on purpose:** The report makes no prediction about whether a send will succeed. It keeps the existing warning about what happens if the machine holding the connection goes away.

### Summary of the change

Only the reachable branch of the threadline-relay probe in instarChannels.ts now reads ctx.relayStatus(). It appends a sentence to detail based on null or connected. The working state and bidirectional direction stay intact.

### Decision-point inventory

The report distinguishes a live connection, a disconnected client and no client at the moment. All three keep the original description of how to reach the agent.

### 1. Over-block

A disconnected local client does not turn a reachable agent into a broken channel or prevent anyone from sending.

### 2. Under-block

A connected server client cannot tell you whether another program is connected or whether any particular send will succeed.

### 3. Level-of-abstraction fit

Simplest sound route: The change affects the wording of the existing channel report. It gives the server no new authority.

### Framework generality

An agent investigating a failed send can see which machine holds the connection and whether the local server is connected.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The agent reads the last sentence of the relay description to check this machine. A request for local information alone still works as before.

### 6. External surfaces

Only agents read this description in the channel report. It never appears on the phone.

### 7. Multi-machine posture

The new sentence describes only the server on the machine answering the question. It adds no machine names or addresses.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An agent can now tell whether this machine has its own connection even when another machine keeps the relay working. The report of 25 December 2026 described two failed sends. When another machine held the connection, the old report left two possibilities open. The local client could be present but not connected, or there could be no local client.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The report reads the local state each time it describes a reachable agent. There is no extra setting to maintain.

### Evidence pointers

tests/unit/relay-withheld-by-policy-state.test.ts. The report of 25 December 2026 described two failed sends. When another machine held the connection, the old report left two possibilities open. The local client could be present but not connected, or there could be no local client.

### Seen before

- **Searched:** I followed the channel report from the server to the check that describes a reachable agent.
- **Found:** A connected server already named its own machine. When another machine held the connection, the report did not say whether the local client was disconnected or absent.
- **Changed:** The report includes that local reading when the agent is reachable.

### Constitution check

One completed run, 112 standards, one possible point. It was right, and the wording changed because of it.

- **Does a missing client prove that none was ever started?** No. The server only knows that there is none at the moment. The first version said "was started"; the sentence, its test and this record now say that this machine has no server client at the moment. The tests ran again on the new version.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and named the place. It changed one sentence after the constitution check, in the program and in its test. No Security Stalls reads the change independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Only the branch for a reachable agent changed. The verdict, the direction, the name of the machine and the warning about its absence are built from the same words as before.
2. The new sentence comes from the reading the local view already uses. It is asked once, and it is a value held in memory.
3. No client, a client without a connection and a connected client each have their own sentence. A client that is still connecting counts as not connected, as in the local view.
4. Every text that can stand in front of the new sentence ends with a full stop, so the description stays readable.
5. The three new cases compare the whole description. The fourth shows that the rest is unchanged, on both versions.
6. The free text of this report is not passed on to the phone; the phone page uses fixed words.

Tier 1. Runtime file: src/core/instarChannels.ts. Test file: tests/unit/relay-withheld-by-policy-state.test.ts.

- **Harm removed.** On 25 December 2026, two messages failed to send on a machine without its own connection. The channel report said “working” and named only another machine.
- **Smallest change.** Add one sentence about this machine's own connection when the agent is reachable.
- **Left out on purpose.** The report makes no prediction about whether a send will succeed. It keeps the existing warning about what happens if the machine holding the connection goes away.
- **Over-block and under-block.** A working relay can appear alongside a disconnected local client. The two readings describe different parts of the same setup.
- **Failure.** When the agent's reachability is uncertain, the report keeps its existing explanation. It also keeps the reason when a pairing rule deliberately closes the relay.
- **Does the server wait?** The server reads a connection state it already holds. It makes no extra request to another machine.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The new sentence describes only the server on the machine answering the question. It adds no machine names or addresses.
- **External surfaces.** Only agents read this description in the channel report. It never appears on the phone.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I followed the channel report from the server to the check that describes a reachable agent.
- **Found:** A connected server already named its own machine. When another machine held the connection, the report did not say whether the local client was disconnected or absent.
- **Changed:** The report includes that local reading when the agent is reachable.

### Constitution check

One completed run, 112 standards, one possible point. It was right, and the wording changed because of it.

- **Does a missing client prove that none was ever started?** No. The server only knows that there is none at the moment. The first version said "was started"; the sentence, its test and this record now say that this machine has no server client at the moment. The tests ran again on the new version.

### Framework generality

An agent investigating a failed send can see which machine holds the connection and whether the local server is connected.

## Member: Links to facts saved before a compaction lead to their files

- **Harm:** before a compaction the agent can save facts, each in a file of its own, and put a link to each into its memory index. The link had a star where the file has its time. Seen on 25 December 2026 in a real index: none of these links led to a file, although every file was there. A fact whose file could not be written got a link too.
- **Smallest change:** the step that writes the file hands back the name it wrote, and the index links exactly this name. A fact that was not saved gets no link. If nothing was saved, the index is not touched.
- **Left out on purpose:** the files and their names, the text of a line beside its link, the 120 characters, the section, the counts and outcomes in the audit file, and links written earlier. No index is created where there is none. The size of the index is a matter of its own.

### Summary of the change

writeFact of src/core/PreCompactionFlush.ts returns the file name it wrote, or null, where it returned true or false. handle collects the saved facts with their names and counts them, and appendMemoryIndex gets only these and links the name. Tier 1.

### Decision-point inventory

None. Which facts are saved is decided as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

Two facts with the same short name in the same millisecond still share one file, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the place where the name is made. The time is not worked out a second time.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The step saves facts for whichever framework it is switched on.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The export of the memory index leaves these lines out by their beginning, which is unchanged. The step is off unless it is switched on.

### 6. External surfaces

One name in one line of the memory index. No new route, no new setting and no new stored data.

### 7. Multi-machine posture

No new state. The files and the index lie side by side on the same machine, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A link is written only for a file that was written, and it names this file. On 25 December 2026, in a real memory index: links with a star in the name; none of them exists as written, and each matches a saved file when the star is read as a pattern.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/PreCompactionFlush.test.ts. On 25 December 2026, in a real memory index: links with a star in the name; none of them exists as written, and each matches a saved file when the star is read as a pattern.

### Seen before

- **Searched:** the step that saves facts, its tests, its written rule, every reader of these lines, open changes and changes not yet landed in the same file.
- **Found:** the written rule asks for index entries and says nothing about the form of the link. The export of the memory index knows these lines by their beginning, "- [precompact: ", and leaves them out as before.
- **Differs:** no other change touches this file. The work on the size of the index is separate and stays so.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, three possible points, answered here; the code stays.

- **Nothing that mattered is silently lost.** The limit is real, it is older than this change, and this change does not touch it. The name of a file is the time of saving and the short name of the fact. If one answer gives the same short name twice and both are saved in the same millisecond, the second text replaces the first. The order for this change keeps the names of the files as they are, so the limit is named in the record and handed on as a piece of its own. The change removes another silent loss: a link that led nowhere, and a link to a fact that was never saved.
- **Bug-Fix Evidence Bar.** The new cases do not test a helper alone. They call `handle`, the same entry the server calls when a compaction is announced, with a transcript file and a stand-in for the model. Then they read the links out of the written index and open the files behind them; the text in each file is the text of its own fact. One look at an index after a real compaction is still owed after installation.
- **An Agent Always Serves a Team.** The change adds no store and changes nobody's access. The index and the files belong to the agent, lie in its own folder on its own machine, and are read by whoever could read them before. Nothing is shared, sent or shown to anybody new. Only the target of a link is different.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at 92a47e8f.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. The index line takes the name that the writing step really used, not a pattern with a star that no link can follow.
2. Only a fact whose file was written reaches the index. If nothing was saved, the index stays as it was, byte for byte.
3. The link is right from the place of the index. Its one reader, the export, goes by the beginning of the line, which is unchanged.
4. The counts in the audit file mean the same as before.

Tier 1. Runtime file: src/core/PreCompactionFlush.ts. Test file: tests/unit/PreCompactionFlush.test.ts.

- **Harm removed.** Before a compaction the agent can save facts, each in a file of its own, and put a link to each into its memory index. The link had a star where the file has its time. Seen on 25 December 2026 in a real index: none of these links led to a file, although every file was there. A fact whose file could not be written got a link too.
- **Smallest change.** The step that writes the file hands back the name it wrote, and the index links exactly this name. A fact that was not saved gets no link. If nothing was saved, the index is not touched.
- **Left out on purpose.** The files and their names, the text of a line beside its link, the 120 characters, the section, the counts and outcomes in the audit file, and links written earlier. No index is created where there is none. The size of the index is a matter of its own.
- **Over-block and under-block.** Links written earlier keep their star. Their files are still there, and the text of the line says which fact it is.
- **Failure.** If a file cannot be written, the fact gets no link; the audit file says how many facts were written, as before. If the index cannot be written, the files stay and nothing else stops, as before.
- **Does the server wait?** None. The step runs beside the compaction, as it did.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The files and the index lie side by side on the same machine, as before.
- **External surfaces.** One name in one line of the memory index. No new route, no new setting and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the step that saves facts, its tests, its written rule, every reader of these lines, open changes and changes not yet landed in the same file.
- **Found:** the written rule asks for index entries and says nothing about the form of the link. The export of the memory index knows these lines by their beginning, "- [precompact: ", and leaves them out as before.
- **Differs:** no other change touches this file. The work on the size of the index is separate and stays so.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, three possible points, answered here; the code stays.

- **Nothing that mattered is silently lost.** The limit is real, it is older than this change, and this change does not touch it. The name of a file is the time of saving and the short name of the fact. If one answer gives the same short name twice and both are saved in the same millisecond, the second text replaces the first. The order for this change keeps the names of the files as they are, so the limit is named in the record and handed on as a piece of its own. The change removes another silent loss: a link that led nowhere, and a link to a fact that was never saved.
- **Bug-Fix Evidence Bar.** The new cases do not test a helper alone. They call `handle`, the same entry the server calls when a compaction is announced, with a transcript file and a stand-in for the model. Then they read the links out of the written index and open the files behind them; the text in each file is the text of its own fact. One look at an index after a real compaction is still owed after installation.
- **An Agent Always Serves a Team.** The change adds no store and changes nobody's access. The index and the files belong to the agent, lie in its own folder on its own machine, and are read by whoever could read them before. Nothing is shared, sent or shown to anybody new. Only the target of a link is different.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The step saves facts for whichever framework it is switched on.

## Member: A failed read at the moment of landing is asked once more

### Three questions

1. **Harm removed, and how often:** since 30 November 5 hand-offs broke off because the one read of the pull request failed, 4 of them in the seven days to 25 December. Three of the four landed 71, 103 and 197 seconds after the failed read, one was landed by hand. On 25 December the next test run started one second after the failure, on the old main, and had to start again: about 3.5 minutes of the test line.
2. **Smallest change:** when the read ends with an error, the same read is made a second time at once, while the line still waits for this landing. One line in one function.
3. **Left out on purpose:** a pause between the two reads, a third read, and the other reads of the merger. The read of main failed 20 times between 30 November and 22 December and not since.

### What is known and what is inferred

- Known: it is not proven that a second read would have worked on 25 December. The next read there came 85 seconds later and took 1.2 seconds; nothing was asked in between.
- Known: if the second read fails too, the line waits longer than today, at most the limit of one read, 30 seconds.
- Known: every read that ends with an error is repeated, whatever the error. If GitHub's tool reports a missing pull request as an error, that is asked twice too, and ends as it does today.

### What changes

- `src/monitoring/greenPrOpenPrList.ts`, `readHandoffPrRow`: a read that ends with an error is made once more at once. After a second error it fails as before.
- `tests/unit/green-pr-open-pr-list.test.ts`: one new case with both sides: one failure and then an answer, two failures and no third read, and a readable answer that is not asked again.

### 1. Over-block

None: nothing is refused that was allowed before.

### 2. Under-block

None: the answer of the second read passes the same checks as the first.

### 3. Level-of-abstraction fit

At the read itself, the only place where the failure is seen while the line still waits.

### 4. Signal vs authority compliance

No permission is touched. The read decides nothing; the checks before a landing stay as they are.

### 4b. Judgment-point check

No judgment is added or removed.

### 5. Interactions

After two failures the outcome is "handoff-read-failed" as before, and the later offers of the same green result (at most three) stay. The limit of a whole hand-off, 30 minutes, stays.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

After a short network failure a finished change can land in the same step instead of a minute or three later.

### Self-action
one repeated read, bounded at one, with no loop and no timer.

### Simplest robust route
simplestRobustRoute: Required outcome: one short failure of the network does not send a green change back to waiting. The wider way, a general rule for repeating every read of the merger, is out: the other reads show no failure since 22 December. Failure prevented: a landing is given up and the next run starts on a main that is about to move. Guard: the new test case, which fails without the change.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored. The read happens on the machine that lands changes; every machine has the same program.

### Team posture
Who may see: nobody sees anything different. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the log of the test line since 30 November, the log of the merger, and the rules for later offers
- **Found:** the later offer after a failed read, which waits for the next round of status reads; a neighbouring reader that already reads twice
- **Differs:** nothing repeats this read while the line still waits.

### Constitution check

run once on 25 December at 19:26, completed, 112 standards, four points.
- **No Unbounded Loops** (no pause, also after a rate limit): answered. It is one extra request, never a series. The four cases of the last seven days were network timeouts after 10 to 15 seconds, and the merger's log names no rate limit among its failed calls (some of them have no category).
- **Judgment Within Floors** (why exactly one repeat): answered. More waiting is already there: the same result is offered up to three times later. A third read would hold the line up to 30 seconds more for a case that was never counted.
- **Judgment Within Floors** (the three later offers, 30 seconds a read, 30 minutes a hand-off): these limits are not touched here.
- **Bug-Fix Evidence Bar** (recovery was not observed): right. The text promised an immediate landing; it now says that the question is asked again, and "Known" names what is not proven.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading. 2026-12-25.
