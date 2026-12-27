# Side-Effects Review — Group: a name is found at once and the first list is complete

**Version / slug:** `group-quick-names-and-a-complete-first-list`

**Change class:** correction — corrects: observed: on 26 December 2026 the server stood still in 58 lookups of a name for more than a quarter of a second each and for 28 seconds together; on 27 December 2026 three cases with invented conversations showed that the first list after a server start gives app conversations without their parent; the second read had it — surface: the lookup of a name in the memory of the agent and the first list of conversations after a server start

1. **Harm, one per member:** (1) The server answers nobody while it looks up a name, because the lookup reads every memory of that kind, one after the other. Seen on 26 December 2026: 58 lookups took more than a quarter of a second each, 28 seconds together. (2) After a server start, the first list came back while the server was still finding out which app conversation belongs under which other one. These conversations stood without their place until the list was read again.
2. **Smallest change:** (1) One index on the name, made where the memory makes its other indexes; the question itself stays word for word the same. LIVE: on with the installation. (2) The first list for a reader waits for that lookup, for at most one second. LIVE: on with the installation.
3. **Left out:** (1) Moving the lookups away from the main thread, and the other calls that can hold the server for a moment. (2) Who may see what, how the place of a conversation is found and every later list stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Looking up a name no longer reads every memory | group-quick-names-and-a-complete-first-list.md | upgrades/side-effects/quick-names-and-a-complete-first-list.eli16.md |
| App conversations stand in their place from the first list on | group-quick-names-and-a-complete-first-list.md | upgrades/side-effects/quick-names-and-a-complete-first-list.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one gives the memory an index on the name and one lets the first list of conversations wait briefly for their place, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the index a revert does. For the first list a revert does.

## Side-effects questions

1. **Over-block:** The first list of a reader after a server start may take up to one second longer.
2. **Under-block:** Other work can still hold the server for a moment; how many of its pauses end with this was not measured. A lookup of more than one second is not waited for; the list then comes without the place, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No permission is touched by the index. The wait decides nothing about who may see what. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The first opening of the memory after the installation takes about 0.1 to 0.2 seconds longer, once. If the database refuses the index, the log says so and the memory opens as before. If something changes in the store while the first lookup runs, the next list waits again, each time at most one second.
6. **External surfaces:** One new line in the log if the database refuses the index; App conversations stand under their parent in the first list after a server start, in the phone app and on the dashboard.
7. **Multi-machine posture:** Every machine makes the index in its own file; an index is never sent to another machine. Each machine waits only for its own lookup; conversations from another machine come as before.
8. **Rollback cost:** revert the commit, or one member's files. The index stays in the database files, where older versions ignore it and it changes no answer. The first list comes without the place again; nothing stored has changed.

## Framework generality

The memory belongs to the server and is the same for claude-code, codex-cli, gemini-cli or another framework. The list comes from the server and is the same for every framework.

## Self-action

unbounded-self-action: one wait of at most one second is added before the first list of conversations; it is taken back when the answer is there, and it starts, sends and repeats nothing.

## Tests

- The index: joined with main, all 784 cases of the 50 named files pass, none skipped. Without the change exactly the two planned cases fail.
- The first list: joined with main, all 1695 cases of the 81 named files pass, none skipped. Without the change exactly the three planned cases fail.

## 6b. Operator-surface quality

No page changes with the index. No page file changes with the first list.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One wait with a limit is added: the first list of conversations waits at most one second. No loop, no repeated job and no retry. The index is made once when the memory opens. The first list waits for the lookup with a limit of one second; the limit is taken back as soon as the answer is there, and nothing is tried again.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The table had indexes on the kind, the source and other fields, and none on the name. The lookup already ran in the background, once for all who ask at the same time; only the first list did not wait for it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the index; one run for the first list), every run completed; every point is answered in the member's record: three possible points for the index, all answered in the record, one possible point for the first list, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A memory is found by its name at once

- **Harm:** the server answers nobody while it looks up a name, because the lookup reads every memory of that kind, one after the other. Seen on 26 December 2026: 58 lookups took more than a quarter of a second each, 28 seconds together.
- **Smallest change:** one index on the name, made where the memory makes its other indexes. The question itself stays word for word the same.
- **Left out on purpose:** moving the lookups away from the main thread, and the other calls that can hold the server for a moment. With the index a lookup is so short that moving it gains nothing.

### Summary of the change

SemanticMemory.ts makes the index idx_entities_name_lower on the name in small letters and the date, if it is missing.

### Decision-point inventory

None. No decision is taken here.

### 1. Over-block

None. No memory is hidden and no lookup is refused.

### 2. Under-block

A database that refuses the index keeps the slow lookup, and the log says so.

### 3. Level-of-abstraction fit

Simplest sound route: in the function that makes the table and its other indexes.

### Framework generality

When the agent sums up a conversation, it looks up every name it finds in its memory, so that nothing is remembered twice.

### 4. Signal and authority

None. No permission is touched. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Every new or changed memory now also writes one line into the index; the database does that itself. The search by words and the search by meaning do not use it.

### 6. External surfaces

None. No page, message, address or setting changes.

### 7. Multi-machine posture

Every machine makes the index in its own file when the memory opens next. An index is derived from the rows and is never sent to another machine.

### 8. Rollback cost

Revert the commit. The index stays in the database files, where it is kept up to date by the database itself, is ignored by older versions and changes no answer.

### Conclusion

Looking up a name no longer holds the server. The log of slow calls on the server: lookups of a name no longer stand in it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats by itself: the index is made once.

### Evidence pointers

tests/unit/SessionActivitySentinel-entity-extraction.test.ts. The log of slow calls on the server: lookups of a name no longer stand in it.

### Seen before

- **What was there:** the table of memories had indexes on the kind, the source and other fields, and none on the name.
- **What the database does now:** it searches the index for exactly this name and takes the oldest match. That holds with a kind and without one.
- **Who asks:** one place, the summary of a conversation, one name after the other.
- **If the database refuses the index:** the log says “Could not build the name index; lookups by name stay slow.” The memory opens, and every lookup answers as before.
- **Not measured:** how many of the server's pauses end with this. Other work can still hold it.

### Constitution check

The check was completed in one run on the first record of this change on 27 December 2026, against 113 standards. It named three points; each is answered here.

- **Verify the State, Not Its Symbol, the plan in the test.** Right, and the test was changed for it. It asks the real database how it carries out the two real questions. A plan that only named the index could also be a walk through the whole index, so the plan must now consist of one step that begins with SEARCH and names the index.
- **Bug-Fix Evidence Bar.** Right, and the text was changed for it: the record no longer says that the agent answers without pauses. It says that the lookup by name no longer causes one. Other work can still hold the server.
- **Side-Effects Review Gate, the way back.** Right, and the text was changed for it: the index is stored in the database and stays there after a revert. An older version leaves it alone, the database keeps it up to date by itself, and it changes no answer.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 27 December 2026, read on 69a093d9367954a1e737fb1f0e8ed27e0628bcd3 and carried on the same day to e4296bc7cd9c2049d74b08725764cc901c834059, which is stricter in one line of the test

- Found right: the two questions stay word for word as they were, so every lookup finds the same memory as before; the index is made in the place where the memory makes its other ones, also when a damaged memory is rebuilt; a database that refuses the index is written to the log and the memory opens as before.
- Asked for in the texts, and done: no number of memories, one meaning for every measured time, and the cost of the first opening.
- The case with the refusing database is a guard: it is green with and without the repair.

Tier 1. Runtime file: src/memory/SemanticMemory.ts. Test file: tests/unit/SessionActivitySentinel-entity-extraction.test.ts.

- **Harm removed.** The server answers nobody while it looks up a name, because the lookup reads every memory of that kind, one after the other. Seen on 26 December 2026: 58 lookups took more than a quarter of a second each, 28 seconds together.
- **Smallest change.** One index on the name, made where the memory makes its other indexes. The question itself stays word for word the same.
- **Left out on purpose.** Moving the lookups away from the main thread, and the other calls that can hold the server for a moment. With the index a lookup is so short that moving it gains nothing.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked.
- **Failure.** If the index cannot be made, a warning goes to the log and the memory opens without it. The next opening tries again. A rebuilt memory gets the index too, because it is made by the same function.
- **Does the server wait?** Less than before. A lookup by name runs on the main thread, and it read every memory of its kind there. Now it goes straight to the name. The first opening after the installation takes about 0.1 to 0.2 seconds longer, once, while the index is built.
- **Layer and authority.** None. No permission is touched. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine makes the index in its own file when the memory opens next. An index is derived from the rows and is never sent to another machine.
- **External surfaces.** None. No page, message, address or setting changes.
- **Rollback.** Revert the commit. The index stays in the database files, where it is kept up to date by the database itself, is ignored by older versions and changes no answer.
- LIVE: on with the installation

### Seen before

- **What was there:** the table of memories had indexes on the kind, the source and other fields, and none on the name.
- **What the database does now:** it searches the index for exactly this name and takes the oldest match. That holds with a kind and without one.
- **Who asks:** one place, the summary of a conversation, one name after the other.
- **If the database refuses the index:** the log says “Could not build the name index; lookups by name stay slow.” The memory opens, and every lookup answers as before.
- **Not measured:** how many of the server's pauses end with this. Other work can still hold it.

### Constitution check

The check was completed in one run on the first record of this change on 27 December 2026, against 113 standards. It named three points; each is answered here.

- **Verify the State, Not Its Symbol, the plan in the test.** Right, and the test was changed for it. It asks the real database how it carries out the two real questions. A plan that only named the index could also be a walk through the whole index, so the plan must now consist of one step that begins with SEARCH and names the index.
- **Bug-Fix Evidence Bar.** Right, and the text was changed for it: the record no longer says that the agent answers without pauses. It says that the lookup by name no longer causes one. Other work can still hold the server.
- **Side-Effects Review Gate, the way back.** Right, and the text was changed for it: the index is stored in the database and stays there after a revert. An older version leaves it alone, the database keeps it up to date by itself, and it changes no answer.

### Framework generality

When the agent sums up a conversation, it looks up every name it finds in its memory, so that nothing is remembered twice.

## Member: The first list after a server start shows app conversations in their place

- **Harm:** after a server start, the first list came back while the server was still finding out which app conversation belongs under which other one. These conversations then stood without their place until the list was read again.
- **Smallest change:** the first list for a reader waits for that lookup, for at most one second.
- **Left out on purpose:** who may see what, how the place of a conversation is found and every later list stay as they are. Telegram conversations get their place in another way and are not touched.

### Summary of the change

waitForFirstList() joins the lookup that is already planned for this reader and ends after one second. The route of the list calls it once, before the rows get their place.

### Decision-point inventory

One, by fixed rules: is something already known for this reader? No text is interpreted and no model is asked.

### 1. Over-block

None. Nothing is refused; the first list can come up to one second later.

### 2. Under-block

When the lookup takes longer than one second, the first list still comes without the place. A later one has it.

### 3. Level-of-abstraction fit

Simplest sound route: the class that keeps the answer; the route only calls it.

### Framework generality

The list comes from the server, not from a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

None. It decides nothing about access; it only waits for an answer that the list already used. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An answer that has become old is renewed as before, without waiting. The separate view of the tree is not touched.

### 6. External surfaces

The list of conversations in the phone app and on the dashboard: where app conversations stand in the first list after a server start.

### 7. Multi-machine posture

Each machine waits only for its own lookup, and only when its own page holds app conversations. Conversations from another machine come as before.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Conclusion

In the tests, the first list after a server start already says where app conversations belong. It has not been seen on a live agent yet. Nothing was measured on a live agent. How long the lookup takes with many conversations is not known; that is why the wait ends after one second.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most one wait per list, never longer than one second. The timer is cleared when the lookup is faster. No repetition of its own.

### Evidence pointers

tests/unit/app-creation-hierarchy.test.ts, tests/integration/app-creation-hierarchy.test.ts, tests/e2e/conversation-tree-native-acceptance.test.ts. Nothing was measured on a live agent. How long the lookup takes with many conversations is not known; that is why the wait ends after one second.

### Seen before

- **Searched:** the route of the list, the lookup behind it, its callers and earlier changes.
- **Found:** the lookup already existed and already ran in the background, once for all who ask at the same time; only the first list did not wait for it.
- **Not a repeat:** main answers the first list without the place; three new cases show it.
- **Honest limit:** shown with invented conversations in tests, not on a live agent yet.

### Constitution check

One completed run, 113 standards, one possible point, answered here; the code stays, and one measurement after the installation is owed.

- **Why one second.** Right: one second was chosen, not measured. It is the most a person waits longer for the first list, and not the time the lookup is expected to need. Without a limit, a slow lookup would hold back the whole list, and the list is what the person wants to open. A lookup of 1.1 seconds means what happens on main every time: the list comes without the place, and a later list has it. A wait that adapts to earlier lookups has nothing to learn from right after a server start, which is the only moment this is about. After the installation the time of the first list is measured once. If it comes near one second, the lookup is the thing to make faster, not the limit.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code

1. One lookup serves all. The wait joins the lookup that already runs for this reader; several callers start none of their own, and a timeout leaves it running.
2. Only the owner's list waits. Whoever has less access passes by at once. What a person may see is not touched.
3. A reader who has a kept answer never waits, also when that answer is out of date; that path is as before. There are at most as many readers as devices, plus the server's own key.
4. The case with the test server of the phone app now takes the ordinary way. Preparing the answer in advance had hidden the fault.
5. An honest limit: if something changes in the store while the first lookup runs, its result is thrown away, and the next list waits again, each time at most one second.

The pass had a condition: without the change, both the signed list and the list of the phone app's test server must fail because the place is missing. The reader ran no tests.

Tier 1. Runtime file: src/server/appCreationHierarchy.ts, src/server/mobileConversationRoutes.ts, scripts/conversation-tree-native-acceptance.mjs. Test file: tests/unit/app-creation-hierarchy.test.ts, tests/integration/app-creation-hierarchy.test.ts, tests/e2e/conversation-tree-native-acceptance.test.ts.

- **Harm removed.** After a server start, the first list came back while the server was still finding out which app conversation belongs under which other one. These conversations then stood without their place until the list was read again.
- **Smallest change.** The first list for a reader waits for that lookup, for at most one second.
- **Left out on purpose.** Who may see what, how the place of a conversation is found and every later list stay as they are. Telegram conversations get their place in another way and are not touched.
- **Over-block and under-block.** Over-block: none. Under-block: a lookup of more than one second is not waited for.
- **Failure.** If the lookup fails, the list goes out with the place unknown, as before. No place is guessed.
- **Does the server wait?** Yes, on purpose and limited: the first list of a reader after a server start, at most one second. If something changes in the store while the first lookup runs, its result is thrown away and the next list waits again, each time at most one second. The same holds when a lookup fails.
- **Layer and authority.** None. It decides nothing about access; it only waits for an answer that the list already used. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine waits only for its own lookup, and only when its own page holds app conversations. Conversations from another machine come as before.
- **External surfaces.** The list of conversations in the phone app and on the dashboard: where app conversations stand in the first list after a server start.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation.

### Seen before

- **Searched:** the route of the list, the lookup behind it, its callers and earlier changes.
- **Found:** the lookup already existed and already ran in the background, once for all who ask at the same time; only the first list did not wait for it.
- **Not a repeat:** main answers the first list without the place; three new cases show it.
- **Honest limit:** shown with invented conversations in tests, not on a live agent yet.

### Constitution check

One completed run, 113 standards, one possible point, answered here; the code stays, and one measurement after the installation is owed.

- **Why one second.** Right: one second was chosen, not measured. It is the most a person waits longer for the first list, and not the time the lookup is expected to need. Without a limit, a slow lookup would hold back the whole list, and the list is what the person wants to open. A lookup of 1.1 seconds means what happens on main every time: the list comes without the place, and a later list has it. A wait that adapts to earlier lookups has nothing to learn from right after a server start, which is the only moment this is about. After the installation the time of the first list is measured once. If it comes near one second, the lookup is the thing to make faster, not the limit.

### Framework generality

The list comes from the server, not from a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.
