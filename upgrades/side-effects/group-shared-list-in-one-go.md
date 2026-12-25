# Side-Effects Review — Group: the shared list of conversations is read in one go, and a record names who asks

**Version / slug:** `group-shared-list-in-one-go`

**Change class:** correction — corrects: observed: on 25 December 2026 full reads of the shared conversation records listed the same two folders 182,400 times in 95 minutes and held the server for 15.5 seconds; on 25 December 2026 597,000 reads of the machine identity and 1.5 million path checks in 95 minutes stood in the record of calls that hold the server under the name of the helper only — surface: the reading of the shared list of conversations and the record of calls that hold the server

1. **Harm, one per member:** (1) The server keeps the shared list of conversations in step between machines. To read the whole list it asked for each entry separately, and for each entry it listed the same two folders again: 182,400 listings in 95 minutes, in which the server stood still for 15.5 seconds. (2) The server keeps a record of the calls that make it stand still. For three small helpers that many places share, the record gave only the name of the helper. Two of them took 21 seconds in 95 minutes, and nobody could see whose calls they were, so no repair could be chosen.
2. **Smallest change:** (1) A full read takes all entries from one question that already exists, and then judges each entry as before. (2) For these three names the record adds who asked, in the same way as it already does for the calls to the terminal program.
3. **Left out:** (1) how entries of different machines are put together, how a conflict is recorded, which machines are left out, and the read of a single entry. The readers of other lists are not touched. (2) which calls are recorded, how often a sample is taken, how much of the call path is kept, the numbers, and every other name in the record.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Each entry is judged as before | group-shared-list-in-one-go.md | upgrades/side-effects/shared-list-in-one-go.eli16.md |
| What is recorded and how often stays the same | group-shared-list-in-one-go.md | upgrades/side-effects/shared-list-in-one-go.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A file that arrives in the middle of a full read is seen by the next one; before, the later entries of the same read could see it. One line of the summary can become several, one for each asker; the summary keeps its fixed number of lines and counts the rest together.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The stored result of the stream reader is used as before. Tools that search the summary for the name of the helper still find it, because the line begins with the same name.
6. **External surfaces:** the server stands still less while the machines keep their list in step; lines of that record name the asker.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Neither change depends on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The shared list of conversations: without the repair 29 of 32 cases of the three test files pass and exactly the three planned ones fail; with it all 474 cases of the 57 named files that run pass (274 unit, 146 integration, 54 end to end), 2 are switched off in main itself.
- The record of calls: without the repair 22 of 24 cases of the test file pass and exactly the two planned ones fail; with it all 112 cases of the 8 named files pass (94 unit, 16 integration, 2 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

The server stands still less, and the record of such calls says who asked.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The shared list is read as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: one for the shared list of conversations, one for the record of calls.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The shared list of conversations is read in one go

- **Harm:** the server keeps the shared list of conversations in step between machines. To read the whole list it asked for each entry separately, and for each entry it listed the same two folders again. On 25 December that was 182,400 listings in 95 minutes; the server stood still for 15.5 seconds in them.
- **Smallest change:** a full read takes all entries from one question that already exists, and then judges each entry as before.
- **Left out on purpose:** how entries of different machines are put together, how a conflict is recorded, which machines are left out, and the read of a single entry. The readers of other lists are not touched.

### Summary of the change

ReplicatedStoreReader.readAll uses an optional whole-store seam when it is supplied; ConversationGraphReplicationRuntime supplies it from the existing loadAllOriginRecords plus its own source. The judgment of each record is shared code. Tier 1.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None.

### 2. Under-block

A file that arrives in the middle of a pass is seen by the next pass. Before, the later entries of the same pass could see it.

### 3. Level-of-abstraction fit

Simplest sound route: the reader of the shared list, where the entries are asked for.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The stored result of the stream reader is used as before.

### 6. External surfaces

None.

### 7. Multi-machine posture

The same on every machine of an agent. Nothing that is sent between machines changes.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

One pass asks once. 182,400 listings and 15.5 seconds of standstill from 09:01 to 10:32 Pacific on 25 December 2026, about 10 seconds an hour. In nearly every window of five minutes the listings come to about five times the number of entries, which fits one full read a minute. Short calls are scaled up from samples. The gain is counted after the installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/ReplicatedStoreReader.test.ts, tests/unit/ReplicatedPeerStreamReader.test.ts, tests/integration/conversation-graph-read-view-cache.test.ts. 182,400 listings and 15.5 seconds of standstill from 09:01 to 10:32 Pacific on 25 December 2026, about 10 seconds an hour. In nearly every window of five minutes the listings come to about five times the number of entries, which fits one full read a minute. Short calls are scaled up from samples. The gain is counted after the installation.

### Seen before

- **Searched:** every caller of the full read, the reader of the shared streams, its stored result, what has landed on these files, and open changes.
- **Found:** the question for the whole list exists already and other parts use it.
- **Differs:** the readers of other shared lists keep the old way, because no harm was counted there.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the one read per pass a fixed limit without judgment?** It is no limit. A pass that needs every entry asks for every entry at once; nothing is refused and nothing is counted. The pass never waits in between, so the server itself cannot write an entry during it; only a file written by another process could arrive. Such an entry was seen by chance before, when its turn had not come yet, and is now seen by the next pass. The whole pass sees one state, which is what both of its callers compare or merge. Who needs one entry fresh still reads that entry alone.

### Second-pass review

**Reviewer:** Increasing Throughput. It gave the order, named the solution and wrote three of the four cases, so this is not an independent reading. The independent reading is that of Ladder Operations, PASS.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The judgment of one entry is one shared method, so both ways decide alike: machines left out are looked up for each entry, conflicts are recorded and settled for each entry.
2. The order of the entries and of the machines within an entry is the same: first the shared streams, then the own source.
3. The stream reader gives a copy, so adding the own source changes nothing in its stored result.
4. An entry held back by the own source is left out in both ways.
5. The other shared lists do not supply the new question and are read as before.
6. A file that arrives in the middle of a pass is seen by the next pass. Before, the later entries of the same pass could see it; now the whole pass sees one state.

Tier 1. Runtime file: src/core/ReplicatedStoreReader.ts, src/server/ConversationGraphReplicationRuntime.ts. Test file: tests/unit/ReplicatedStoreReader.test.ts, tests/unit/ReplicatedPeerStreamReader.test.ts, tests/integration/conversation-graph-read-view-cache.test.ts.

- **Harm removed.** The server keeps the shared list of conversations in step between machines. To read the whole list it asked for each entry separately, and for each entry it listed the same two folders again. On 25 December that was 182,400 listings in 95 minutes; the server stood still for 15.5 seconds in them.
- **Smallest change.** A full read takes all entries from one question that already exists, and then judges each entry as before.
- **Left out on purpose.** How entries of different machines are put together, how a conflict is recorded, which machines are left out, and the read of a single entry. The readers of other lists are not touched.
- **Over-block and under-block.** None known.
- **Failure.** If the whole list cannot be asked for, the old way entry by entry is taken.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same on every machine of an agent. Nothing that is sent between machines changes.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every caller of the full read, the reader of the shared streams, its stored result, what has landed on these files, and open changes.
- **Found:** the question for the whole list exists already and other parts use it.
- **Differs:** the readers of other shared lists keep the old way, because no harm was counted there.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the one read per pass a fixed limit without judgment?** It is no limit. A pass that needs every entry asks for every entry at once; nothing is refused and nothing is counted. The pass never waits in between, so the server itself cannot write an entry during it; only a file written by another process could arrive. Such an entry was seen by chance before, when its turn had not come yet, and is now seen by the next pass. The whole pass sees one state, which is what both of its callers compare or merge. Who needs one entry fresh still reads that entry alone.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: The record of calls that hold the server says who asks

- **Harm:** the server keeps a record of the calls that make it stand still. For three small helpers that many places share, the record gave only the name of the helper. On 25 December two of them took 21 seconds in 95 minutes, and nobody could see whose calls they were, so no repair could be chosen.
- **Smallest change:** for these three names the record adds who asked, in the same way as it already does for the calls to the terminal program.
- **Left out on purpose:** which calls are recorded, how often a sample is taken, how much of the call path is kept, the numbers, and every other name in the record.

### Summary of the change

sumCallerFrom treats loadIdentity, assertGraphLocalPath and readAllSessionsCached like the helpers behind withSyncOp: the label becomes "helper for asker", and listed helpers in between are passed over. Capture and sampling are unchanged. Tier 1.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None. The record refuses nothing.

### 2. Under-block

One line of the summary can become several, one for each asker. The summary keeps its fixed number of lines and counts the rest together, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that names a caller in the summary.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Tools that search the summary for the name of the helper still find it: the line begins with the same name.

### 6. External surfaces

None.

### 7. Multi-machine posture

Each machine writes its own record, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The record can answer who asks, and the repair can be chosen from it. On 25 December 2026 from 09:01 to 10:32 Pacific: 597,000 reads of the machine identity, 13.2 seconds, and 1,499,400 path checks, 7.7 seconds, all without an asker. Short calls are scaled up from samples. The function itself takes about 1.5 microseconds for such a name, before 2.1, measured alone on written call paths.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/SyncCallRecorder.test.ts. On 25 December 2026 from 09:01 to 10:32 Pacific: 597,000 reads of the machine identity, 13.2 seconds, and 1,499,400 path checks, 7.7 seconds, all without an asker. Short calls are scaled up from samples. The function itself takes about 1.5 microseconds for such a name, before 2.1, measured alone on written call paths.

### Seen before

- **Searched:** the recorder and its tests, what has landed on it, every reader of the summary lines, and open changes.
- **Found:** the rule that names a helper together with its asker exists already, for calls to the terminal program.
- **Differs:** that rule looks for one wrapper; these three helpers are called without it.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is it shown that the failure stops?** Before the installation it is shown on written call paths: two of the new cases ask for exactly the names that were missing in the record; they fail on the code of today and pass with the change. The runs are named in this record. That the live record then names the askers can only be seen on a running server, so it is looked at after the installation, and nothing here claims it already.

### Second-pass review

**Reviewer:** Increasing Throughput. It gave the order and named the solution, so this is not an independent reading. The independent readings are those of Safe Build, the owner of the file, and Ladder Operations, both PASS.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Only the function that names a caller in the summary changes. What is captured, and how often, is untouched.
2. Frames are taken from the call path one at a time and only as many as needed, so an ordinary name costs less than before.
3. The three names must match the whole name of the function, alone or after a dot. A longer word such as reloadIdentity does not match.
4. A listed helper asked by another listed helper is named with the first caller outside the list. When the path ends first, the name stays as before.
5. The names for the terminal program do not change, also when their asker is one of the three.
6. The call path holds ten frames, the recorder's own among them. A deep chain of helpers can therefore still end without an asker, and then keeps the plain name (found by Ladder Operations).

Tier 1. Runtime file: src/monitoring/SyncCallRecorder.ts. Test file: tests/unit/SyncCallRecorder.test.ts.

- **Harm removed.** The server keeps a record of the calls that make it stand still. For three small helpers that many places share, the record gave only the name of the helper. On 25 December two of them took 21 seconds in 95 minutes, and nobody could see whose calls they were, so no repair could be chosen.
- **Smallest change.** For these three names the record adds who asked, in the same way as it already does for the calls to the terminal program.
- **Left out on purpose.** Which calls are recorded, how often a sample is taken, how much of the call path is kept, the numbers, and every other name in the record.
- **Over-block and under-block.** None known.
- **Failure.** If the call path ends before the asker, the line stays as it was.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes its own record, as before.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the recorder and its tests, what has landed on it, every reader of the summary lines, and open changes.
- **Found:** the rule that names a helper together with its asker exists already, for calls to the terminal program.
- **Differs:** that rule looks for one wrapper; these three helpers are called without it.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is it shown that the failure stops?** Before the installation it is shown on written call paths: two of the new cases ask for exactly the names that were missing in the record; they fail on the code of today and pass with the change. The runs are named in this record. That the live record then names the askers can only be seen on a running server, so it is looked at after the installation, and nothing here claims it already.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
