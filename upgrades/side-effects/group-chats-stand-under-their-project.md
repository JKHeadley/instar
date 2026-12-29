- **Harm:** the chat list shows a chat under its project only when a record of its place exists. Most older chats never got one, because the record is written only when a chat is opened in the new way. The owner could move a chat himself, but his move waited until every machine of the agent was connected, and until then the list did not change. This was seen on 28 December 2026.
- **Smallest change:** the agent may write the missing record for chats that have none, in small batches it can take back. A move of the owner goes into the same record at once. Every list already reads that record.
- **Left out on purpose:** the shared graph, its rules and its waiting changes stay as they are. No chat is renamed or deleted, nobody may read more than before, and no list is drawn in a new way.

# Side-Effects Review — Group: chats can stand under their project, and the owner decides

**Version / slug:** `group-chats-stand-under-their-project`

**Change class:** correction — corrects: observed: on 28 December 2026 most chats in the list stood beside each other without the project they belong to, and a move the owner made did not show while a machine was away — surface: the chat list in the app and on the web

## Summary of the change

src/core/ChatPlacements.ts plans, writes and takes back placements, and writes the owner’s own moves. The record of a place in src/core/ChiefOfStaffStore.ts can name its batch, the time a change was decided and a change that was taken back. src/server/chatPlacementServer.ts collects the choices of the owner that the shared graph holds or that still wait. Lists and importer keep their paths; the importer into the shared graph leaves the placements of the agent out, so that taking them back stays complete.

## Composition

The single member is upgrades/side-effects/chats-stand-under-their-project.md, with its plain record upgrades/side-effects/chats-stand-under-their-project.eli16.md and its release fragment upgrades/next/chats-stand-under-their-project.md.

## Decision-point inventory

One is added: which rows of a batch are placed. The code decides by facts it can read: a decision of the owner, a waiting change, an existing place, a project above, and whether the chat may be shown. The meaning, which chat belongs to which project, comes from the session that sends the batch, after reading the chat.

## 1. Over-block

A batch waits while a machine that answers runs an older version, and it names that machine. It does not wait for a machine that is away.

## 2. Under-block

The code checks that a parent leads to a project, not that the chat is about that project.

## 3. Level-of-abstraction fit

Simplest sound route: the record of places, which every list already reads. Repairing each list would have needed several places, and the shared graph cannot open while a machine is away.

## Framework generality

The list and the record are the same for claude-code, codex-cli, gemini-cli or another framework.

## 4. Signal and authority

The agent may place only chats without any decision. A record that is not marked as the agent’s own always wins, whatever its time. The change gives no right to read a chat, binds no project and records nothing in the name of the owner. A row may say that the agent opened the chat, when its last message came, and that Telegram no longer knows the topic. These notes are only stored here and decide nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The importer of the shared graph skips the placements of the agent. A change of the owner that the shared graph refuses later is taken out of the record as well, so that the list says the same as the refusal.

## 6. External surfaces

The chat lists on the web and in the app show more chats under a project. There are three routes for the agent: place, take back, and list the batches.

## 7. Multi-machine posture

The machine that leads writes the record, and the others receive it as before. A batch waits while a machine that answers runs an older version. A move the owner made on a machine that was away still wins when it arrives.

## 8. Rollback cost

Take the batches back, then revert the commit. An older version ignores the new fields and reads the newest record of a chat.

## Conclusion

A chat without a place can be put under its project and taken back, and a choice of the owner wins in every order of arrival that the cases try. A batch reads the history of places once and writes at most 50 small records. The lists read the same record as before.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, no repeat and no message is added.

## Evidence pointers

tests/unit/chat-placements.test.ts, tests/unit/work-front-doors-graph.test.ts, tests/integration/chat-placements-owner-move.test.ts, tests/e2e/chief-of-staff-alive.test.ts. A batch reads the history of places once and writes at most 50 small records. The lists read the same record as before.

## Seen before

- **Searched:** the record of places, its readers in the lists, the shared graph with its importer and its queue, the batch preview for project bindings, and open pull requests.
- **Found:** every list reads the record of places. The shared graph opens only when all signed machines are connected.
- **Reused:** the existing record and its journal, the existing queue of the owner’s changes and the existing rule for what may be shown. The batch preview for bindings writes nothing and is not needed here.
- **Not a repeat:** two existing cases and two new test files fail without the change.
- **Honest limit:** the agent places a chat only when somebody has found out where it belongs. This change does not guess it.

## Constitution check

One completed run on 28 December 2026 at 19:47 Pacific, 113 standards, four possible points, all answered. No line of code changed after it.

- **Why at most 50 rows in one batch (Judgment Within Floors)?** It is the size of one page and no judgment. The agent may send as many batches as it needs, so no placement is refused by the number. Each row is one lasting record, written one after another; a small page keeps other writes from waiting long and lets the agent read each answer before it goes on. The number itself was not measured.
- **Why does a batch wait for a machine with an older version (Judgment Within Floors)?** An older version takes the newest record as the valid one. It does not know that a choice of the owner wins over a later placement of the agent. While such a machine answers, the lists could disagree about his own choice. Only machines that answer are asked, the answer names the one that is behind, and the owner's own moves never wait for this.
- **What may members and guests see and change (An Instar Agent Always Serves a Team)?** Nothing changes for them. Each list still leaves out every chat the reader may not see, also as a parent and in a count. The three new routes are for the agent only. The way in which the owner moves a chat keeps its present check of who may do it.
- **How would wrong placements be noticed (Observability)?** Each answer says how many chats were placed and why others were not. The list of batches counts the chats that still stand where the batch put them. A chat the owner moved or removed is no longer counted, so the difference shows his corrections. The first ten chats are looked at together before more follow.

## Second-pass review

**Reviewer:** Identity and Security read the code four times on 28 December 2026 and wrote none of the change, the cases or this record.

**Verdict:** PASS

1. The first reading found that a time window decided between two moves of the owner. The order in which he decided now counts, also for moves two seconds apart.
2. It found that taking back a cancelled move counted as a new decision. It now removes only the cancelled move, and what stood before stands again.
3. It found that a hidden chat could be written into the record before it was checked. Every place that writes now asks first.
4. The second reading found refusals of the shared graph that left the move on the screen. Every final refusal now goes one way, which takes the move back first.
5. The third reading found that a failed withdrawal was only logged. The refusal now waits and is tried again, and a cancel says that it did not work.
6. It asked that an old project is never shown as the new choice of the owner. A chat he moves into a group without a chat of its own now stands under nothing until the shared graph shows the group.
7. The fourth reading passed.

**Added by the author after the fourth reading, and read by the same reader:** one stored note, that Telegram no longer knows a topic, and one comment on the line that logs a failed withdrawal. The note decides nothing here.
