# Side-Effects Review — Group: search goes on when a machine is silent, and letters are saved without a standstill

**Version / slug:** `group-silent-machines-and-saved-letters`

**Change class:** correction — corrects: observed: in December 2026 one machine that did not answer made every search and every refresh of the session list wait the full time again; on 27 December 2026 from 18:44:29 to 18:49:29 the server stood still for 136 of 300 seconds while it saved and read messages between agents — surface: the session list and the search in conversations and agent server, messages between agents

1. **Harm, one per member:** (1) A single machine that does not answer made every search and every refresh of the session list wait for the full time again. (2) Nothing else happened while the server saved a message between agents. When the disk was slow, no page opened and no message was taken.
2. **Smallest change:** (1) After two missed deadlines the next request waits only briefly for that machine and lists it among the missing machines. A successful answer brings it back. LIVE: on with the installation. (2) The same saving, by calls that let the server work on until the disk answers. Who saves still waits for the disk. Changes of one message that arrive during a write are written together. LIVE: on with the installation.
3. **Left out:** (1) The order of search results, the matching of text and the rules for ending sessions stay the same. (2) The two short index lines for each new message and the rare moves to the archive are still written in place.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Sessions and search keep moving when a machine is silent | group-silent-machines-and-saved-letters.md | upgrades/side-effects/silent-machines-and-saved-letters.eli16.md |
| The server works on while it saves a message between agents | group-silent-machines-and-saved-letters.md | upgrades/side-effects/silent-machines-and-saved-letters.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps the session list and the search moving when a machine does not answer and one lets the server work on while it saves a message between agents, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the session list and the search a revert does. For the saving of messages a revert does.

## Side-effects questions

1. **Over-block:** A machine that is just coming back can be missed by one request with the short wait; the answer names it, and its next answer restores the normal wait. A message file that is damaged is now an error when the same message is saved again; before, it was passed over in silence.
2. **Under-block:** The first two requests to a silent machine still wait the full time. The index lines are still written in place, so a very slow disk can still cost short pauses.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A short wait gives no right to end a session or to conclude anything from missing data. Saving a message decides nothing; who may see and act does not change. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The list and the search name the machines that are missing; no old rows fill the gap, so an ended session cannot come back. Changes of one message apply in the order they were asked for, and a read waits for a write under way.
6. **External surfaces:** The session list and the search answer sooner and name the missing machine; None for the saving of messages.
7. **Multi-machine posture:** Each machine keeps its own record of who was silent; nothing is shared. Each machine keeps its own folder of messages, because it is the record of what that machine sent and received.
8. **Rollback cost:** revert the commit, or one member's files. Every search waits the full time for a silent machine again. The server stands still again while it saves a message.

## Framework generality

The session list and the search work the same for every engine. Messages between agents are saved the same way for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The session list and search, joined with main, on 27 December 2026: without the repair but with the new tests 40 of 44 cases of the four test files pass and exactly four fail. With it all 5403 cases of the 311 named files pass, none skipped.
- The saving of messages, joined with main, on 27 December 2026: without the repair but with the new tests exactly six cases of the two test files fail and the other 63 pass. With it none of the 1414 cases of the 79 named files fails; one case is skipped on every machine, with and without this change.

## 6b. Operator-surface quality

No new element in the session list or the search; the missing computer is named where it was named before. No page and no message changes for the saving of messages.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The session list and the search get no new loop, timer or retry. The saving of messages gets no new loop, schedule or model call.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The page reader already named missing machines; only the wait was the full time again and again. The lists already read without blocking; only the single reads and writes still blocked.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the session list and the search; one run for the saving of messages), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, one possible point, answered in the review record, One completed run on 27 December 2026, seven notes, three repaired and four answered in the review record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Sessions and search keep moving when a machine stops answering

- **Harm:** A single unresponsive machine could make every search or refresh wait for the full timeout again.
- **Smallest change:** After two missed deadlines, the next request waits only briefly for that machine and lists it among the missing machines. A successful response brings it back.
- **Left out on purpose:** The search ranking, text matching and session cleanup rules stay the same.

### Summary of the change

After two missed deadlines, the next request waits only briefly for that machine and lists it among the missing machines. A successful response brings it back. A slow answer within the normal deadline still counts. No past search or old session list fills a gap, so a session that has ended cannot reappear from an earlier response.

### Decision-point inventory

- After two missed deadlines, the next request waits only briefly for that machine and lists it among the missing machines. A successful response brings it back.
- A slow answer within the normal deadline still counts. No past search or old session list fills a gap, so a session that has ended cannot reappear from an earlier response.

### 1. Over-block

A slow answer within the normal deadline still counts. No past search or old session list fills a gap, so a session that has ended cannot reappear from an earlier response.

### 2. Under-block

The regression cases cover both search modes, repeated missed deadlines, an empty result from the absent machine and its return.

### 3. Level-of-abstraction fit

Simplest sound route: After two missed deadlines, the next request waits only briefly for that machine and lists it among the missing machines. A successful response brings it back.

### Framework generality

Each machine has its own deadline history. Simultaneous readers may share a current request for the same question. Results are not saved for a later search. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

The session list and conversation search report incomplete coverage to their callers. The search ranking, text matching and session cleanup rules stay the same.

### 6. External surfaces

The session list and conversation search report incomplete coverage to their callers.

### 7. Multi-machine posture

Each machine has its own deadline history. Simultaneous readers may share a current request for the same question. Results are not saved for a later search.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Sessions and search keep moving when a machine stops answering. The verification plan has 4 named failures on the old code, 306 files in list-G2.txt and 125 additional files in joined-owed.txt.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing permissions and ownership checks still apply.

### Evidence pointers

tests/e2e/sessions-pool-scope-lifecycle.test.ts, tests/integration/conversation-search.test.ts, tests/integration/sessions-pool-scope.test.ts, tests/unit/conversation-peer-pages.test.ts. The verification plan has 4 named failures on the old code, 306 files in list-G2.txt and 125 additional files in joined-owed.txt.

### Seen before

The earlier behavior at 4a39d1e3487d was checked against the callers in the change record. A single unresponsive machine could make every search or refresh wait for the full timeout again.

### Constitution check

One run on 27 December 2026 at 18:58 Pacific checked 113 standards and all 4,467 characters. It flagged a possible loss of coverage after transient congestion. The existing page reader allows two full waits before it limits a subsequent wait to 400 milliseconds. A response after 4.5 seconds still counts within the normal five seconds. The shorter wait can miss a recovering machine on that read. The response names that machine and the next successful answer restores the normal wait. Search and session lists never substitute retained rows. This is a limit on how long a request waits and confers no authority to end a session or infer a result from missing data.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author, reviewed the code and tests.

**Verdict:** PASS

The code keeps no old session rows or search text. A missing computer stays in the failure list. Duplicate cleanup has no candidate on that computer and takes no action.

Tier 1. Runtime file: src/server/conversationPeerPages.ts, src/server/mobileConversationSearchRoutes.ts, src/server/routes.ts. Test file: tests/e2e/sessions-pool-scope-lifecycle.test.ts, tests/integration/conversation-search.test.ts, tests/integration/sessions-pool-scope.test.ts, tests/unit/conversation-peer-pages.test.ts.

- **Harm removed.** A single unresponsive machine could make every search or refresh wait for the full timeout again.
- **Smallest change.** After two missed deadlines, the next request waits only briefly for that machine and lists it among the missing machines. A successful response brings it back.
- **Left out on purpose.** The search ranking, text matching and session cleanup rules stay the same.
- **Over-block and under-block.** A slow answer within the normal deadline still counts. No past search or old session list fills a gap, so a session that has ended cannot reappear from an earlier response.
- **Failure.** A slow answer within the normal deadline still counts. No past search or old session list fills a gap, so a session that has ended cannot reappear from an earlier response.
- **Does the server wait?** Each machine has its own deadline history. Simultaneous readers may share a current request for the same question. Results are not saved for a later search.
- **Layer and authority.** The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine has its own deadline history. Simultaneous readers may share a current request for the same question. Results are not saved for a later search.
- **External surfaces.** The session list and conversation search report incomplete coverage to their callers.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at 4a39d1e3487d was checked against the callers in the change record. A single unresponsive machine could make every search or refresh wait for the full timeout again.

### Constitution check

One run on 27 December 2026 at 18:58 Pacific checked 113 standards and all 4,467 characters. It flagged a possible loss of coverage after transient congestion. The existing page reader allows two full waits before it limits a subsequent wait to 400 milliseconds. A response after 4.5 seconds still counts within the normal five seconds. The shorter wait can miss a recovering machine on that read. The response names that machine and the next successful answer restores the normal wait. Search and session lists never substitute retained rows. This is a limit on how long a request waits and confers no authority to end a session or infer a result from missing data.

### Framework generality

Each machine has its own deadline history. Simultaneous readers may share a current request for the same question. Results are not saved for a later search. The behavior follows the data available to each installation.

## Member: The server goes on working while it saves a message between agents

### Three questions

1. **Harm removed, and how often:** nothing else happens while the server saves a message between agents. On 27 December 2026, from 18:44:29 to 18:49:29, the folder of these messages answered slowly and the server stood still for 136 of 300 seconds: no page opened and no message was taken.
2. **Smallest change:** the same saving, by calls that let the server work on until the disk answers. Who saves still waits for the disk. Changes of one message that arrive during a write are written together.
3. **Left out on purpose:** the two short index lines for each new message, and the moves to the archive, which are rare. Both cost little in the same record.

### What is known and what is inferred

- Known from the record of slow calls: changing a message cost about 79 of those seconds, saving a new one about 59, reading about 21. Everything else in this part was small.
- Known: the folder answered slowly because other programs were listing it as a whole at that time. That has been stopped. This change makes sure that a slow folder, whatever the reason, no longer stops the server.
- Known: every caller already waited for the result, so no caller changes. One thing is new for them: to read a message and then change it was one step, and now the disk lies between. A confirmation that arrives in just those milliseconds can be overwritten by the mark for a message that still waits; that message is then typed into the session once more. This is rare and does no harm; the delivery itself keeps its own claim for each message.
- Not measured: the effect in a slow folder on the running server. It is counted for two days after the installation.

### What changes

- `src/messaging/MessageStore.ts`: `save`, `updateDelivery`, `updateEnvelope`, `markManyUndelivered`, `saveIfAbsent`, `exists` and `get` no longer block. A small helper, `change`, keeps the order of changes to one message, writes a whole file and puts it in place, and tells everyone who waits when it is on the disk or could not be written. A read that a change of the same message overtakes is repeated, at most three times, and only then done in one blocking step.

### 1. Over-block

A message file that is there but damaged is now an error when the same message is saved or replaced again. Before, the first was silently taken as saved and the second wrote over it.

### 2. Under-block

The index lines are still written in place. Several servers on one folder are kept apart only for a first save that asks for it, as before.

### 3. Level-of-abstraction fit

In the store itself, the one place all saving passes through.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

Saving now takes real time, so two parts could work on one message at once. Three rules cover that: changes of one message apply in the order they were asked for; a read waits for a change under way, so nobody sees a state that is not on the disk yet; a message is moved away only when no write to it is under way. After a crash a file is whole, old or new, as before; an unfinished side file may stay behind and is never read.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

Pages open and messages arrive also while agents write to each other a lot.

### Self-action
none new.

### Simplest robust route
simplestRobustRoute: Required outcome: a slow disk makes one message slow, not the whole server. Saving later, after the sender was told, is out: a crash would then lose a message that was reported as saved. Failure prevented: a server that stands still for minutes. Guard: tests hold the disk back and check that nobody is told too early, that the order stays, that a failed write is reported, and that a removed message stays removed.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine keeps its own folder of messages. Reason: machine-local by nature, since it is the record of what this machine sent and received.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every caller of the store and every other place that writes into its folder
- **Found:** all callers wait for the result; the listing functions already read without blocking
- **Differs:** only the single reads and writes still blocked.

### Constitution check

One run on 27 December 2026 checked an earlier version of this text against every rule, with seven notes. Three led to repairs: a read blocked again as soon as any other message changed; a read could show a state that was not on the disk yet; a first save with a claim could be overwritten by another save of the same message. The other four: `exists` answers as before when the disk refuses; how many messages are in work is limited by those who send, as before; moving a message away waits for the writes that are under way, and only a message that is changed without a pause could hold it up; who may see and act does not change.

### Second-pass review

**Reviewer:** No Security Stalls, 27 December 2026, on head 5ac343fb: VERDICT: PASS. The code was read, not run. The read in place stays for a message that never comes to rest. Nobody acts any more on a state that a crash would take back. A claim could be overwritten by a plain save before; that was a real gap and is closed.
After that reading only two existing tests changed (they count file reads); the same reader compared them, found the numbers right and no assertion weaker, and moved the pass to head 974ffb4c, whose program lines are the same.
