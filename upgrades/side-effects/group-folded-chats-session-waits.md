# Side-Effects Review — Group: old chats stand folded, a conversation can wait for a result, and local senders are counted

**Version / slug:** `group-folded-chats-session-waits`

**Change class:** correction — corrects: observed: on 28 December 2026 old chats the agent had made for itself stood one by one in the open list of the owner, because the only sign that let a chat fold needs an unbroken history, and old chats rarely have one; and on 29 December 2026 the server refused the first preview of a batch of chat places, because one reachable computer ran an older version; and a conversation outside a managed project had to check repeatedly for a result or depend on a later turn to notice it; and ordinary installations could not say which messages between agents on the same machine a check of the sender would refuse — surface: the list of conversations in the apps and the dashboard, the placing of chats under their project, the monitoring of projects, and agents that receive messages on the same machine

1. **Harm, one per member:** (1) Agents open chats for their own work. When it is over, these chats stay in the list of the owner, and the ones that matter are hard to find among them. (2) The agent places chats under their project in batches. While one paired computer is awake with an older version, the server refused every batch and every preview. (3) An agent that waits for a test, a pull request or an order in an ordinary conversation had to ask again and again, or noticed the result only when somebody wrote. (4) Before a check of the sender may refuse a message between two agents on one machine, it has to be known what it would refuse. Ordinary installations did not count it.
2. **Smallest change:** (1) One new sign, for display only. It stands when the records of a chat were read and no message of a person was found, the chat belongs to no project, and no running session works in it. LIVE: on with the installation; a chat folds only once its record says that its messages were read. (2) The check that already lists such computers no longer refuses; it gives their names back with the answer. LIVE: on with the installation. (3) A session writes down one specific wait for its own conversation. The check that already runs in the background reads the state and sends the result as an internal message. LIVE: where the existing check of project waits is switched on. (4) The check runs everywhere, counts its result and lets the message go on. LIVE: on with the installation, only as a count; a check that was turned off stays off, and one that already refuses goes on doing so.
3. **Left out:** (1) Who may see which chat, the strict sign that the agent worked alone, the search, the order of the list and every screen stay. No chat is deleted, closed, renamed or moved. (2) A place that the owner chose or removed counts as before. A batch is still refused when the list of computers cannot be read, and on every computer that does not lead. (3) Only waits that were named count. No conversation is searched, nothing is signed up by itself, no model is called and no person gets a message. (4) The rules for rights, pairing and delivery stay. Where the list of trusted agents is missing, the existing counter says so.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Old chats of the agent can stand in one folded section | group-folded-chats-session-waits.md | upgrades/side-effects/folded-chats-session-waits.eli16.md |
| Chats can be placed while one computer is still on an older version | group-folded-chats-session-waits.md | upgrades/side-effects/folded-chats-session-waits.eli16.md |
| A conversation can wait for a result without a project | group-folded-chats-session-waits.md | upgrades/side-effects/folded-chats-session-waits.eli16.md |
| A check of senders on the same machine counts what it would refuse | group-folded-chats-session-waits.md | upgrades/side-effects/folded-chats-session-waits.eli16.md |

S2306 changes one line of src/server/routes.ts, the words of a refusal for a wrong batch of chat places; S2262 adds the entry `registerSessionWait` and the block `connectSessionWaits` in other places of it. In src/core/ChatPlacements.ts S2306 changes what a row of a batch can carry and when a placed chat takes a later reading; S2349 changes the answer about computers with an older version. In src/data/awareness/chat-placements.md S2306 describes the new sign of a row, and S2349 changes the sentence about a computer with an older version. In tests/unit/chat-placements.test.ts each of the two has its own cases. S2349 is built on top of S2306, so both are already joined there. The joined run tests all of them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** they belong to the same place of the agent, its conversations: which of them stand open in the list, what a conversation waits for, and who writes to it from the same computer, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** Placing a chat does not look at waits, and a wait does not look at the place of a chat. An older computer named in the answer to a batch changes nothing about who a chat belongs to.
- **Which setting removes it?** For the folded chats a revert does. For the places a revert does. For the waits a revert does. For the count of senders a revert does; the existing setting still turns the check off.

## Side-effects questions

1. **Over-block:** A chat in which a person did write, in records that are gone everywhere, can be folded. It is one tap away and comes back with the next message. No batch is refused any more only because of an older computer. While the conversation is paused by its owner, the result waits too. The count alone refuses nothing.
2. **Under-block:** The sign means that no message of a person was found in the records that were read, not that nobody ever wrote there. The older computer shows the places already and catches up with the rest after its update. The message service can take a result before the conversation has read it, and a conversation that moves between computers in that moment can get it twice. An installation without a list of trusted agents counts it as missing and cannot say more.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The sign is for display only and gives no access, no memory and no right. The choice of the owner stands above every batch. The server checks that the session belongs to the conversation; a wait gives no right to write to a project. None is given and none is taken by default. See docs/signal-vs-authority.md.
5. **Interactions:** Placing a chat does not look at waits, and a wait does not look at the place of a chat. An older computer named in the answer to a batch changes nothing about who a chat belongs to. If one of the sources cannot be read, the list answers as before and nothing is folded. The names of the older computers stand in the answer, so that the agent can look again after their update. A source that cannot be read stays unknown and is asked again later. A second wait for a run or a pull request whose answer has not changed ends after a day and says so. An old setting that was written down but never in effect cannot switch the refusal on after the update.
6. **External surfaces:** The rows of the list carry the field `quietAgentChat` for the owner, the list says `foldsQuietChats`, and the request that puts chats in their place takes `noPersonFound` instead of three fields that nothing used; The answer to a batch of places names the computers with an older version; An agent registers its own wait through `POST /work/projects/<key>/momentum/session-waits`; the result comes back as an internal message; The health answer says that the check runs and what it counted; no message changes.
7. **Multi-machine posture:** Only the computer that receives the messages sets the sign; the others tell it, as numbers without text or names, where a person wrote and where a session works. Only the leading computer places chats; an older one shows the places and catches up after its update. The leading computer checks the waits. Repeats across computers are only held back once every receiver has this version. Each machine counts for itself.
8. **Rollback cost:** revert the commit, or one member's files. The field in the record is ignored, and every chat stands in the open list again. Batches that were placed stay readable for the version before. The records stay; results that are still open wait until a version that knows them runs again. Ordinary installations stop counting; nothing is stored that needs a repair.

## Framework generality

The list is the same for every engine. Placing a chat is the same for every engine. The wait and its result are the same for every engine. The check is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The folded chats, joined with main, on 29 December 2026: without the repair but with the new tests exactly the twelve planned cases of 96 fail. With it all 1532 cases of the 94 named files pass on a Mac, taken over two runs, none skipped.
- The places, joined with main, on 29 December 2026: without the repair but with the new tests exactly the three planned cases of 18 fail. With it all 1984 cases of the 119 named files pass, taken over two runs on Macs; ten more are switched off in main itself.
- The waits, joined with main, on 29 December 2026: without the repair but with the new tests exactly the seventeen planned cases of 114 fail. With it all 20854 cases of the 219 named files pass, taken over three runs on Linux and on Macs; 13 more are switched off in main itself.
- The count of senders, joined with main, on 29 December 2026: without the repair but with the new tests exactly the seven planned cases of 45 fail. With it all 3200 cases of the 280 named files pass, taken over two runs, none skipped.

## 6b. Operator-surface quality

No words of a screen change; apps that do not know the sign ignore it. No page changes for this part. No page changes for this part. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No new loop: the log is read once in the background, as before. No loop. The existing pass, with at most fifty sources each time; it starts no new check after thirty seconds, and later waits get their turn in the next pass. No loop: one count for each message.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The strict sign existed; it cannot be proven any more for chats whose first messages are gone. The check existed; it names instead of refusing. Projects could already wait like this; ordinary conversations could not. The check existed, but ordinary installations left it off.

## Constitution check

Checked for each change by 29 December 2026 (one run for the folded chats; one check for the places; one check for the waits; one check for the count of senders), every run completed; every point is answered in the member's record: One completed run for the folded chats on 29 December 2026 with four possible points; all are answered in its record, One completed check for the places against 113 standards with four possible points, all answered in its record, One completed check for the waits against 113 standards with seven findings; all are answered in its record, One completed check for the count of senders against 113 standards; each finding is answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Old chats of the agent can stand in one folded section

- **Harm:** Agents open chats for their own work. When that work is over, the chats stay in the owner's list, and the chats that matter are hard to find among them. The list could fold such a chat only with an unbroken proof that no person ever wrote in it. An old chat rarely has that proof, so it stayed.
- **Smallest change:** one new sign for the owner's list, for display only. It stands when three things are true at the moment of reading: the chat's records were read and no message of a person was found, the chat is no project and belongs to none, and no running session works in it. A new message ends it at once. The simplest way that holds: no new address, no setting, one field in the record that already holds the place of a chat.
- **Left out on purpose:** who may see which chat, the strict sign that the agent alone worked in a chat, the search, the order of the list, and every screen. No chat is deleted, closed, renamed or moved.

### Summary of the change

quietAgentChats.ts: the rule and what computers tell each other; mobileConversationRoutes.ts: the sign, decided anew on every page, and each chat listed once; AgentServer.ts: running sessions, fixed chats and the record; poolRouteGet.ts: how a request from another computer of the agent is told apart from one with the access key; ChatPlacements.ts and ChiefOfStaffStore.ts: the one new field; TelegramAdapter.ts: in which chats the log shows a person.

### Decision-point inventory

None. All of it follows records and fixed rules.

### 1. Over-block

Nothing is refused. A chat whose records could not be read stays in the open list.

### 2. Under-block

A computer that does not answer, or runs an older version, cannot say which sessions work there; its chats can be folded until it answers. A question the agent asked long ago is known only to the app and the dashboard, which keep such a chat in sight themselves.

### 3. Level-of-abstraction fit

Simplest sound route: the list of conversations, because it already decides what stands in the folded section, and the record of a chat's place, because it already holds what the agent knows about a chat.

### Framework generality

No framework difference. The list is built in the server, the same for claude-code, codex-cli, gemini-cli and any other framework.

### 4. Signal and authority

No change. The sign is for display only: it gives no access, no memory and no right, and the strict sign of agent work does not rest on it. The numbers of chats go only to another computer of the same agent over the signed connection, and only for chats that it lists itself. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment of a model is involved.

### 5. Interactions

The strict sign of agent work stays as it was and is decided separately. A place the owner chose is never written over, also not by a later reading.

### 6. External surfaces

The rows of the list get one new field, quietAgentChat, for the owner only; the list itself says foldsQuietChats on every page when this computer decides it, so that an app knows whether later pages can bring folded chats. The request that puts chats in their place takes one new field, noPersonFound, instead of three that nothing used. Apps that do not know the sign ignore it. No new address, no new setting.

### 7. Multi-machine posture

Only the computer that receives the messages may set the sign. Every other computer that answers tells it, over the signed connection between the computers, in which chats its own log shows a person and which chats its sessions work in: numbers only, no text and no names. If a computer says that it could not read its log, nothing folds. One that does not answer, or still runs a version from before this question, is not waited for; what it says later counts at once, and a message of a person it once told is remembered.

### 8. Rollback cost

Revert the commit. The field in the record is then ignored, and every chat stands in the open list again.

### Conclusion

The open list holds the chats that matter, and a chat comes back as soon as anything speaks for it. To be looked at after the installation: after it the session that built it reads the list once and compares, chat by chat: how many fold, that each chat stands in the list once, and that no folded chat holds a message of a person, a running session or a project. It opens the section in the dashboard and in one app, and brings one chat back with a message.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. Everything is decided when the list is read.

### Evidence pointers

tests/unit/quiet-agent-chats.test.ts, tests/unit/chat-placements.test.ts, tests/unit/telegram-latest-topic-entries.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts. To be looked at after the installation: after it the session that built it reads the list once and compares, chat by chat: how many fold, that each chat stands in the list once, and that no folded chat holds a message of a person, a running session or a project. It opens the section in the dashboard and in one app, and brings one chat back with a message.

### Seen before

- **Searched:** how a chat gets into the folded section today, what the message log of each computer can still say about old chats, and which facts the record of a chat holds.
- **Found:** the strict proof cannot be made any more for a chat whose first messages are no longer in any log. It stays as it is for everything that rests on it; folding a list needs less.
- **Also found:** a chat known to two computers could stand in the list twice, once at its date and once without one at the end. It is listed once now, at its newest date.
- **Honest limit:** the sign means that no message of a person was found in the records that were read. It does not mean that nobody ever wrote there.

### Constitution check

One completed run on the final record on 29 December 2026 at 03:35 Pacific, 113 standards, four possible points, all answered here:

- **A chat can fold while a computer that works in it does not answer (Verify the State, Not Its Symbol):** true, and meant so. The record names it as a limit. Folding is for display only, the chat is one tap away, and the next message in it brings it back. Keeping every chat in sight whenever one computer sleeps would fill the list each night again.
- **One look after the installation is no continuing measure (Observability):** the look compares every folded chat once with its message log, its sessions and its project. A steady counter would be a second reader of the same facts, and a wrong fold is seen and undone by the next message or a pin. No counter is added.
- **The look after the installation is done by a session by hand (No Manual Work):** nobody of the owner's side does anything. It is one single look with a list of what to compare, by the session that wrote the change. A standing program for a sign that only folds a display would cost more than it protects.
- **The look stands only in the future (No Deferrals):** a look at the running installation cannot come before the installation. It is held as an order with a date, given by the project that wants the folding, and closes only with the counts.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the full difference on 28 December 2026 in three rounds, and every correction after them.

**Verdict:** PASS

1. The sign means only that a chat may be folded. It opens nothing, places nothing, and the strict sign of agent work does not rest on it.
2. The first reading found that a request with only the access key of the agent was treated like one from another computer. It is told apart now, by the signed connection between the computers, and a case holds that.
3. It found that a message of a person in the own log was remembered only when everything else could be read. It is remembered on every reading of the owner now.
4. It found that an unread message counted only on the copy that is shown. It counts on every copy now.
5. The rule was then made simpler: who opened a chat and how old it is no longer count. The reader agreed, because the sign changes no right, and asked that it is described as "no human message found in the checked records".
6. An open question from before the reading keeps a chat in sight in the app and the dashboard, which alone know such questions. That is tested there, not here.

The run without the change was made on the head before the move onto the present release; the added and removed lines are the same.

Tier 1. Runtime file: src/server/quietAgentChats.ts, src/server/mobileConversationRoutes.ts, src/server/AgentServer.ts, src/core/poolRouteGet.ts, src/core/ChatPlacements.ts, src/core/ChiefOfStaffStore.ts, src/messaging/TelegramAdapter.ts, src/server/routes.ts. Test file: tests/unit/quiet-agent-chats.test.ts, tests/unit/chat-placements.test.ts, tests/unit/telegram-latest-topic-entries.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts.

- **Harm removed.** Agents open chats for their own work. When that work is over, the chats stay in the owner's list, and the chats that matter are hard to find among them. The list could fold such a chat only with an unbroken proof that no person ever wrote in it. An old chat rarely has that proof, so it stayed.
- **Smallest change.** One new sign for the owner's list, for display only. It stands when three things are true at the moment of reading: the chat's records were read and no message of a person was found, the chat is no project and belongs to none, and no running session works in it. A new message ends it at once. The simplest way that holds: no new address, no setting, one field in the record that already holds the place of a chat.
- **Left out on purpose.** Who may see which chat, the strict sign that the agent alone worked in a chat, the search, the order of the list, and every screen. No chat is deleted, closed, renamed or moved.
- **Over-block and under-block.** A chat in which a person did write, in records that are gone everywhere, can be folded. It is one tap away and comes back with the next message.
- **Failure.** If any of the sources cannot be read, the list answers as before and nothing is folded.
- **Does the server wait?** The log is read once in the background, as before. The list asks no computer more often than before and waits for none longer.
- **Layer and authority.** No change. The sign is for display only: it gives no access, no memory and no right, and the strict sign of agent work does not rest on it. The numbers of chats go only to another computer of the same agent over the signed connection, and only for chats that it lists itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the computer that receives the messages may set the sign. Every other computer that answers tells it, over the signed connection between the computers, in which chats its own log shows a person and which chats its sessions work in: numbers only, no text and no names. If a computer says that it could not read its log, nothing folds. One that does not answer, or still runs a version from before this question, is not waited for; what it says later counts at once, and a message of a person it once told is remembered.
- **External surfaces.** The rows of the list get one new field, quietAgentChat, for the owner only; the list itself says foldsQuietChats on every page when this computer decides it, so that an app knows whether later pages can bring folded chats. The request that puts chats in their place takes one new field, noPersonFound, instead of three that nothing used. Apps that do not know the sign ignore it. No new address, no new setting.
- **Rollback.** Revert the commit. The field in the record is then ignored, and every chat stands in the open list again.
- LIVE: on with the installation; a chat folds only once its record says that its messages were read

### Seen before

- **Searched:** how a chat gets into the folded section today, what the message log of each computer can still say about old chats, and which facts the record of a chat holds.
- **Found:** the strict proof cannot be made any more for a chat whose first messages are no longer in any log. It stays as it is for everything that rests on it; folding a list needs less.
- **Also found:** a chat known to two computers could stand in the list twice, once at its date and once without one at the end. It is listed once now, at its newest date.
- **Honest limit:** the sign means that no message of a person was found in the records that were read. It does not mean that nobody ever wrote there.

### Constitution check

One completed run on the final record on 29 December 2026 at 03:35 Pacific, 113 standards, four possible points, all answered here:

- **A chat can fold while a computer that works in it does not answer (Verify the State, Not Its Symbol):** true, and meant so. The record names it as a limit. Folding is for display only, the chat is one tap away, and the next message in it brings it back. Keeping every chat in sight whenever one computer sleeps would fill the list each night again.
- **One look after the installation is no continuing measure (Observability):** the look compares every folded chat once with its message log, its sessions and its project. A steady counter would be a second reader of the same facts, and a wrong fold is seen and undone by the next message or a pin. No counter is added.
- **The look after the installation is done by a session by hand (No Manual Work):** nobody of the owner's side does anything. It is one single look with a list of what to compare, by the session that wrote the change. A standing program for a sign that only folds a display would cost more than it protects.
- **The look stands only in the future (No Deferrals):** a look at the running installation cannot come before the installation. It is held as an order with a date, given by the project that wants the folding, and closes only with the counts.

### Framework generality

No framework difference. The list is built in the server, the same for claude-code, codex-cli, gemini-cli and any other framework.

## Member: Chats can be placed while one computer is still older

- **Harm:** the agent places chats under their project in batches. As long as one paired computer is awake with an older version, the server refuses every batch, and a preview too. On 29 December 2026 the first real preview was refused for this reason: one such computer was awake, and its update was a week away.
- **Smallest change:** the check that already lists such computers no longer refuses. It gives their names back with the answer. Nothing else is new: no route, no setting, no record.
- **Left out on purpose:** a place the owner chose or removed counts as before. A batch is still refused when the list of computers cannot be read, and on every computer that does not lead.

### Summary of the change

src/core/ChatPlacements.ts no longer refuses a batch because of an older computer and adds its name to the answer. src/server/chatPlacementServer.ts has the same check with a corrected explanation. The instructions of the agent say the new rule.

### Decision-point inventory

One is removed: whether an older computer that is awake stops a batch. Two limits are known. An undo is an undo in the tree only: a later change of the leading computer can leave copies in the shared chat groups. And a move the owner makes late, on an older computer, wins in the shared groups but can leave an old row in the tree, until the batch is taken back for that chat. A computer that wakes up later is not in an answer given before.

### 1. Over-block

A list of computers that cannot be read refuses the whole batch, as before.

### 2. Under-block

If the lead moves to an older computer later, that computer can copy places into the shared chat groups, if its import of the tree is switched on. Taking the batch back removes the places from the tree only, not such copies. The check from before did not prevent this either: a computer that sleeps was never counted.

### 3. Level-of-abstraction fit

Simplest sound route: the placing itself, where the refusal stood. The check of the versions stays where it is and is still the only one.

### Framework generality

The check and the record are the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

The agent may place nothing it could not place before. A decision of the owner that has arrived always wins. The change gives no right to read a chat. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The answer of the route gets one more field, and only when there is something to name. The route that takes a batch back and the one that lists batches are unchanged.

### 6. External surfaces

One route answers differently: with an older computer awake it now does the work and adds the names of those computers. The reason for an unreadable list of computers has a new name. Its only caller is the agent itself.

### 7. Multi-machine posture

The computer that leads writes the record; the others receive it as before. A computer with an older version shows the chat under its project like any other place and reads the record in full after its update. If the computer that leads is itself the older one, nothing is placed: it has no such route, and every other computer answers that it does not lead.

### 8. Rollback cost

Revert the commit. Batches that were placed stay readable for the version before, and can be taken back there too.

### Conclusion

One computer that has not been updated yet no longer stops the placing of chats, and the answer says which one it is. Nothing is read more often: the same list of computers is read once for each batch, as before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, no repeat and no message is added.

### Evidence pointers

tests/unit/chat-placements.test.ts, tests/e2e/chief-of-staff-alive.test.ts. Nothing is read more often: the same list of computers is read once for each batch, as before.

### Seen before

- **Searched:** the placing of chats, the check of the versions, the older version as it runs there, the writer of the shared chat groups, and open pull requests.
- **Found:** the older version keeps the whole record as it came and reads it again after its update.
- **Reused:** the existing list of computers, the existing preview and undo.
- **Not a repeat:** three cases fail without the change.
- **Honest limit:** see the two limits under decision points: an undo reaches the tree only, and a late move of the owner can leave an old row in the tree.

### Constitution check

One completed run on 29 December 2026 at 04:01 Pacific, 113 standards, four possible points, all answered. None of them asks for another change of the code.

- **Can the tree and the shared chat groups differ (Cross-Store Coherence Is an Invariant)?** Yes, in two rare cases, and both stand under "Decision-point inventory". This change creates neither of them: a computer that was asleep was never counted, so both could happen with the old check too. In each case a decision of the owner wins, and taking the batch back for that chat clears the old row of the tree. A repair that compares the two stores by itself would be a change of its own.
- **Why does an unreadable list of computers still refuse the batch, and the preview (Judgment Within Floors)?** Because the answer promises to name every older computer. Without the list it would name none, and that would read like "all are up to date". The refusal costs a second try and moves nothing. The security reading asked for it to stay.
- **Who may see or change such a place (An Instar Agent Always Serves a Team)?** The same people as before. A place says under which project a chat is listed. It gives nobody the right to read the chat, and it goes through the same writer and the same rules for the owner's own choices as before.
- **Was the fault run, not only read (Bug-Fix Evidence Bar)?** Yes. The readers read; the test rows ran. Without the change exactly the three planned cases fail, one of them against a running server, and with it they pass. The numbers stand under "Verification" of the pull request.

### Second-pass review

**Reviewer:** Two other sessions, on 29 December 2026: Identity and Security read the form before the code, and a second builder read the code. Neither wrote any of the change, the cases or this record.

**Verdict:** PASS

1. The reader of the form agreed that older computers are named and the batch goes through, and asked that two refusals stay: an unreadable list of computers, and an older computer that leads.
2. The reader of the code confirmed that the second one needs no code of its own: the placing asks whether this computer leads before it looks at the list, and the shared chat groups are written under the same lead.
3. Both read the older version: it keeps the record as it came.
4. Both asked for the limits to stand in this record: an undo works in the tree only, a late move of the owner can leave an old row in the tree, and a computer that wakes up later is not in an answer given before. All three are under decision points.
5. The three planned cases fail at their own assertion without the change, by reading. No reader ran a test.

Tier 1. Runtime file: src/core/ChatPlacements.ts, src/server/chatPlacementServer.ts, src/data/awareness/chat-placements.md. Test file: tests/unit/chat-placements.test.ts, tests/e2e/chief-of-staff-alive.test.ts.

- **Harm removed.** The agent places chats under their project in batches. As long as one paired computer is awake with an older version, the server refuses every batch, and a preview too. On 29 December 2026 the first real preview was refused for this reason: one such computer was awake, and its update was a week away.
- **Smallest change.** The check that already lists such computers no longer refuses. It gives their names back with the answer. Nothing else is new: no route, no setting, no record.
- **Left out on purpose.** A place the owner chose or removed counts as before. A batch is still refused when the list of computers cannot be read, and on every computer that does not lead.
- **Over-block and under-block.** Over-block: when the list of computers cannot be read, the batch is refused, although it might have been harmless. Under-block: an older computer that is awake no longer stops a batch.
- **Failure.** If the list of computers cannot be read, the whole batch is refused with its own reason and nothing is written.
- **Does the server wait?** No.
- **Layer and authority.** The agent may place nothing it could not place before. A decision of the owner that has arrived always wins. The change gives no right to read a chat. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that leads writes the record; the others receive it as before. A computer with an older version shows the chat under its project like any other place and reads the record in full after its update. If the computer that leads is itself the older one, nothing is placed: it has no such route, and every other computer answers that it does not lead.
- **External surfaces.** One route answers differently: with an older computer awake it now does the work and adds the names of those computers. The reason for an unreadable list of computers has a new name. Its only caller is the agent itself.
- **Rollback.** Revert the commit. Batches that were placed stay readable for the version before, and can be taken back there too.
- LIVE: on with the installation.

### Seen before

- **Searched:** the placing of chats, the check of the versions, the older version as it runs there, the writer of the shared chat groups, and open pull requests.
- **Found:** the older version keeps the whole record as it came and reads it again after its update.
- **Reused:** the existing list of computers, the existing preview and undo.
- **Not a repeat:** three cases fail without the change.
- **Honest limit:** see the two limits under decision points: an undo reaches the tree only, and a late move of the owner can leave an old row in the tree.

### Constitution check

One completed run on 29 December 2026 at 04:01 Pacific, 113 standards, four possible points, all answered. None of them asks for another change of the code.

- **Can the tree and the shared chat groups differ (Cross-Store Coherence Is an Invariant)?** Yes, in two rare cases, and both stand under "Decision-point inventory". This change creates neither of them: a computer that was asleep was never counted, so both could happen with the old check too. In each case a decision of the owner wins, and taking the batch back for that chat clears the old row of the tree. A repair that compares the two stores by itself would be a change of its own.
- **Why does an unreadable list of computers still refuse the batch, and the preview (Judgment Within Floors)?** Because the answer promises to name every older computer. Without the list it would name none, and that would read like "all are up to date". The refusal costs a second try and moves nothing. The security reading asked for it to stay.
- **Who may see or change such a place (An Instar Agent Always Serves a Team)?** The same people as before. A place says under which project a chat is listed. It gives nobody the right to read the chat, and it goes through the same writer and the same rules for the owner's own choices as before.
- **Was the fault run, not only read (Bug-Fix Evidence Bar)?** Yes. The readers read; the test rows ran. Without the change exactly the three planned cases fail, one of them against a running server, and with it they pass. The numbers stand under "Verification" of the pull request.

### Framework generality

The check and the record are the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: A conversation can wait for a result

- **Harm:** A conversation outside a managed project had to check repeatedly for a result or depend on a later turn to notice it.
- **Smallest change:** Let a session record a specific wait for its own conversation. The existing background pass checks the status and sends the result through the internal message service.
- **Left out on purpose:** Only explicit waits qualify. There is no transcript search, automatic enrollment, new model call or direct message to a person.

### Summary of the change

Let a session record a specific wait for its own conversation. The existing background pass checks the status and sends the result through the internal message service.

### Decision-point inventory

- The server verifies the live conversation binding and target scope. Only the server chooses the delivery identifier from the wait and answer revision. This does not grant project write access.
- An unavailable source remains unknown. An unavailable recipient can leave the result pending. A legacy receiver can leave delivery uncertain even when no message arrived.

### 1. Over-block

A pause delays checks. The message service can accept a result before the recipient reads it. A move between computers can produce a duplicate.

### 2. Under-block

An unavailable source remains unknown. An unavailable recipient can leave the result pending. A legacy receiver can leave delivery uncertain even when no message arrived.

### 3. Level-of-abstraction fit

Simplest sound route: Let a session record a specific wait for its own conversation. The existing background pass checks the status and sends the result through the internal message service.

### Framework generality

The server uses the same journal and message service across session engines.

### 4. Signal and authority

The server verifies the live conversation binding and target scope. Only the server chooses the delivery identifier from the wait and answer revision. This does not grant project write access. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The leading machine checks waits. Update all receivers before relying on duplicate suppression across machines. An order closed by an answer letter needs no extra notice.

### 6. External surfaces

The existing project wait checker must be enabled. An ordinary session registers its own wait through POST /work/projects/<key>/momentum/session-waits with its conversation binding.

### 7. Multi-machine posture

The leading machine checks waits. Update all receivers before relying on duplicate suppression across machines. An order closed by an answer letter needs no extra notice.

### 8. Rollback cost

Revert the commit and preserve existing records. The service managing rollback must account for outstanding results until a compatible checker resumes.

### Conclusion

Only explicit waits qualify. There is no transcript search, automatic enrollment, new model call or direct message to a person. Compare checks and model calls for the day before and the day after installation. Live counts remain unmeasured. The new path reads status directly without a model.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing scheduler owns the pass. Each pass uses the existing schedule. A failed check cannot start another pass or another session. The record closes after acceptance or when the order already supplied its result. An unreachable source can remain pending indefinitely. There is no automatic age limit or guarantee that every accepted wait will finish.

### Evidence pointers

tests/e2e/project-momentum-alive.test.ts, tests/integration/project-momentum-write-routes.test.ts, tests/unit/MomentumWaitCheckService.test.ts, tests/unit/message-router.test.ts, tests/unit/messages-cross-machine-relay.test.ts. Compare checks and model calls for the day before and the day after installation. Live counts remain unmeasured. The new path reads status directly without a model.

### Seen before

A conversation outside a managed project had to check repeatedly for a result or depend on a later turn to notice it.

### Constitution check

The run on 29 December 2026 at 03:32 Pacific checked 113 standards and returned 7 findings. The responses follow.

The source count and elapsed time bound separate costs. Fast responses can still use many repository requests. A slow service can consume a pass with very few responses. Fifty sources by default and thirty seconds to start checks are scheduling choices. Neither is a measured optimum or a deadline for a result. A rotating cursor gives later entries a turn. A request already in progress can finish later.

Each pass uses the existing schedule. A failed check cannot start another pass or another session. The record closes after acceptance or when the order already supplied its result. An unreachable source can remain pending indefinitely. There is no automatic age limit or guarantee that every accepted wait will finish.

A stable delivery identifier covers a retry to an updated receiver. A move or an older receiver weakens that protection. Acceptance alone cannot establish that the message was read. Compare the registration, accepted message and closed record for a controlled wait after installation. Count duplicates, uncertain deliveries and the oldest open wait alongside model calls and checks over a day on each side of the update.

Undoing the change preserves the records and disables this automatic check. Restore the compatible checker to resume processing them. The service responsible for the rollback should track outstanding results during the gap. The person who asked for the work does not inherit that job.

### Second-pass review

**Reviewer:** Claude Builder Three and Project Momentum

**Verdict:** PASS on the code.

Claude Builder Three checked the code and Project Momentum checked the scope and the lifecycle fixture. The test supplies the wait service after the optional setup callback. The release carry preserves the source and all five test files.

Tier 1. Runtime file: src/core/MomentumEvidenceReaders.ts, src/core/MomentumWaitCheck.ts, src/core/MomentumWaitCheckService.ts, src/core/SessionWaits.ts, src/data/awareness/project-momentum.md, src/messaging/MessageRouter.ts, src/messaging/MessageStore.ts, src/server/projectMomentumRuntime.ts, src/server/projectMomentumWriteRoutes.ts, src/server/routes.ts. Test file: tests/e2e/project-momentum-alive.test.ts, tests/integration/project-momentum-write-routes.test.ts, tests/unit/MomentumWaitCheckService.test.ts, tests/unit/message-router.test.ts, tests/unit/messages-cross-machine-relay.test.ts.

- **Harm removed.** A conversation outside a managed project had to check repeatedly for a result or depend on a later turn to notice it.
- **Smallest change.** Let a session record a specific wait for its own conversation. The existing background pass checks the status and sends the result through the internal message service.
- **Left out on purpose.** Only explicit waits qualify. There is no transcript search, automatic enrollment, new model call or direct message to a person.
- **Over-block and under-block.** A pause delays checks. The message service can accept a result before the recipient reads it. A move between computers can produce a duplicate.
- **Failure.** An unavailable source remains unknown. An unavailable recipient can leave the result pending. A legacy receiver can leave delivery uncertain even when no message arrived.
- **Does the server wait?** Registration awaits the ownership and source checks. The background pass starts checks for up to 50 sources by default and stops starting new ones after 30 seconds. It does not hold a conversation open until the result arrives.
- **Layer and authority.** The server verifies the live conversation binding and target scope. Only the server chooses the delivery identifier from the wait and answer revision. This does not grant project write access. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The leading machine checks waits. Update all receivers before relying on duplicate suppression across machines. An order closed by an answer letter needs no extra notice.
- **External surfaces.** The existing project wait checker must be enabled. An ordinary session registers its own wait through POST /work/projects/<key>/momentum/session-waits with its conversation binding.
- **Rollback.** Revert the commit and preserve existing records. The service managing rollback must account for outstanding results until a compatible checker resumes.
- LIVE: The existing project wait checker must be enabled. An ordinary session registers its own wait through POST /work/projects/<key>/momentum/session-waits with its conversation binding.

### Seen before

A conversation outside a managed project had to check repeatedly for a result or depend on a later turn to notice it.

### Constitution check

The run on 29 December 2026 at 03:32 Pacific checked 113 standards and returned 7 findings. The responses follow.

The source count and elapsed time bound separate costs. Fast responses can still use many repository requests. A slow service can consume a pass with very few responses. Fifty sources by default and thirty seconds to start checks are scheduling choices. Neither is a measured optimum or a deadline for a result. A rotating cursor gives later entries a turn. A request already in progress can finish later.

Each pass uses the existing schedule. A failed check cannot start another pass or another session. The record closes after acceptance or when the order already supplied its result. An unreachable source can remain pending indefinitely. There is no automatic age limit or guarantee that every accepted wait will finish.

A stable delivery identifier covers a retry to an updated receiver. A move or an older receiver weakens that protection. Acceptance alone cannot establish that the message was read. Compare the registration, accepted message and closed record for a controlled wait after installation. Count duplicates, uncertain deliveries and the oldest open wait alongside model calls and checks over a day on each side of the update.

Undoing the change preserves the records and disables this automatic check. Restore the compatible checker to resume processing them. The service responsible for the rollback should track outstanding results during the gap. The person who asked for the work does not inherit that job.

### Framework generality

The server uses the same journal and message service across session engines.

## Member: A check of senders on the same machine counts what it would refuse

- **Harm:** Ordinary installations lacked evidence about which local messages a sender check would refuse.
- **Smallest change:** Count the results of sender checks without refusing messages by default.
- **Left out on purpose:** Where no trust manager is available, the existing counter records the missing dependency.

### Summary of the change

Count the results of sender checks without refusing messages by default.

### Decision-point inventory

A dormant dryRun setting cannot enable enforcement on an ordinary agent after the update.

### 1. Over-block

Existing rules for permission, pairing and delivery remain in effect on each machine.

### 2. Under-block

Where no trust manager is available, the existing counter records the missing dependency.

### 3. Level-of-abstraction fit

Simplest sound route: A dormant dryRun setting cannot enable enforcement on an ordinary agent after the update.

### Framework generality

Observe sender checks on the same machine by default.

### 4. Signal and authority

Existing rules for permission, pairing and delivery remain in effect on each machine. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Identity checked all combinations of stored and live settings and development status. Enforcement decisions were unchanged.

### 6. External surfaces

Agents receiving messages on the same machine.

### 7. Multi-machine posture

Existing rules for permission, pairing and delivery remain in effect on each machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Count the results of sender checks without refusing messages by default. Identity reviews the counters after a full day. Enforcement requires a separate decision.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Identity reviews the counters after a full day. Enforcement requires a separate decision after that review.

### Evidence pointers

tests/e2e/threadline/a2a-local-route-trust-alive.test.ts, tests/integration/threadline/a2a-local-route-trust.test.ts, tests/unit/a2a-local-route-trust.test.ts. Identity reviews the counters after a full day. Enforcement requires a separate decision.

### Seen before

- **Searched:** src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/scaffold/templates.ts, src/threadline/localRouteTrust.ts
- **Who calls it:** Agents receiving messages on the same machine.
- **Reused:** A dormant dryRun setting cannot enable enforcement on an ordinary agent after the update.
- **Not used:** Where no trust manager is available, the existing counter records the missing dependency.

### Constitution check

The review checked 113 standards and raised two questions.

- Rule 57. The day of observation comes from the rollout plan in the local route trust design. It gives Identity a full daily cycle to inspect. No timer in the code enables enforcement. The reviewer must assess the traffic sample separately.
- Rule 116. The simplestRobustRoute runs the existing sender check on the receiving computer and records its result in the existing counters. Explicit opt-outs stay off, and the default stops at observation. A missing trust manager leaves the route under its existing permission rules. A second delivery path would duplicate these checks.

### Second-pass review

**Reviewer:** Identity and Security Levels
**Verdict:** PASS on the code.

Identity checked the settings and the upgrade path. Explicit choices survive the update. Identity reviewed a full day of evidence and cleared observation only. Compatibility checks used signed and legacy examples. No pair of live versions was tested by the reviewer.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/scaffold/templates.ts, src/threadline/localRouteTrust.ts. Test file: tests/e2e/threadline/a2a-local-route-trust-alive.test.ts, tests/integration/threadline/a2a-local-route-trust.test.ts, tests/unit/a2a-local-route-trust.test.ts.

- **Harm removed.** Ordinary installations lacked evidence about which local messages a sender check would refuse.
- **Smallest change.** Count the results of sender checks without refusing messages by default.
- **Left out on purpose.** Where no trust manager is available, the existing counter records the missing dependency.
- **Over-block and under-block.** A missing trust manager counts as missing. Observation alone cannot prevent a delivery.
- **Failure.** A missing trust manager leaves the delivery rules in place.
- **Does the server wait?** The check uses the existing local trust manager and introduces no network request.
- **Layer and authority.** Existing rules for permission, pairing and delivery remain in effect on each machine. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Existing rules for permission, pairing and delivery remain in effect on each machine.
- **External surfaces.** Agents receiving messages on the same machine.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/scaffold/templates.ts, src/threadline/localRouteTrust.ts
- **Who calls it:** Agents receiving messages on the same machine.
- **Reused:** A dormant dryRun setting cannot enable enforcement on an ordinary agent after the update.
- **Not used:** Where no trust manager is available, the existing counter records the missing dependency.

### Constitution check

The review checked 113 standards and raised two questions.

- Rule 57. The day of observation comes from the rollout plan in the local route trust design. It gives Identity a full daily cycle to inspect. No timer in the code enables enforcement. The reviewer must assess the traffic sample separately.
- Rule 116. The simplestRobustRoute runs the existing sender check on the receiving computer and records its result in the existing counters. Explicit opt-outs stay off, and the default stops at observation. A missing trust manager leaves the route under its existing permission rules. A second delivery path would duplicate these checks.

### Framework generality

Observe sender checks on the same machine by default.
