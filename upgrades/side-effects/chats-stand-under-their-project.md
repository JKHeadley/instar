# Chats can stand under their project, and the owner decides: side effects

**Change class:** correction — corrects: observed: on 28 December 2026 most chats in the list stood beside each other without the project they belong to, and a move the owner made did not show while a machine was away — surface: the chat list in the app and on the web

Tier 1. Runtime file: src/core/ChatPlacements.ts, src/server/chatPlacementServer.ts, src/core/ChiefOfStaffStore.ts, src/core/ChiefOfStaffLoop.ts, src/core/CreationPlacementSnapshot.ts, src/core/workFrontDoorsGraph.ts, src/core/types.ts, src/commands/server.ts, src/server/AgentServer.ts, src/server/CapabilityIndex.ts, src/server/ConversationGraphDefault.ts, src/server/ConversationGraphDefaultSurface.ts, src/server/ConversationGraphOwnerChanges.ts, src/server/ConversationGraphReplicationRuntime.ts, src/server/ConversationGraphSurface.ts, src/server/routes.ts, src/data/awareness/chat-placements.md. Test file: tests/unit/chat-placements.test.ts, tests/unit/work-front-doors-graph.test.ts, tests/integration/chat-placements-owner-move.test.ts, tests/e2e/chief-of-staff-alive.test.ts.

- **Harm removed.** The chat list shows a chat under its project only when a record of its place exists. Most older chats never got one, because the record is written only when a chat is opened in the new way. The owner could move a chat himself, but his move waited until every machine of the agent was connected, and until then the list did not change. This was seen on 28 December 2026.
- **Smallest change.** The agent may write the missing record for chats that have none, in small batches it can take back. A move of the owner goes into the same record at once. Every list already reads that record.
- **Left out on purpose.** The shared graph, its rules and its waiting changes stay as they are. No chat is renamed or deleted, nobody may read more than before, and no list is drawn in a new way.
- **Over-block and under-block.** Over-block: a batch is refused as a whole when the history, the waiting changes of the owner, the list of projects or the rule for hidden chats cannot be read. It can be sent again. Under-block: a chat can be placed under the wrong project if the row names the wrong one; the owner can move it, or the batch is taken back.
- **Failure.** What cannot be read refuses the batch with a reason and writes nothing. If a move of the owner cannot be written into the record, the move itself stays saved and the log says so. If a refused move cannot be taken out of the record, the refusal waits and is tried again. If a cancelled move cannot be taken out, the owner sees that it did not work, and the same tap again finishes it.
- **Does the server wait?** No.
- **Layer and authority.** The agent may place only chats without any decision. A record that is not marked as the agent’s own always wins, whatever its time. The change gives no right to read a chat, binds no project and records nothing in the name of the owner. A row may say that the agent opened the chat, when its last message came, and that Telegram no longer knows the topic. These notes are only stored here and decide nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that leads writes the record, and the others receive it as before. A batch waits while a machine that answers runs an older version. A move the owner made on a machine that was away still wins when it arrives.
- **External surfaces.** The chat lists on the web and in the app show more chats under a project. There are three routes for the agent: place, take back, and list the batches.
- **Rollback.** Take the batches back, then revert the commit. An older version ignores the new fields and reads the newest record of a chat.
- LIVE: on with the installation.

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

## Framework generality

The list and the record are the same for claude-code, codex-cli, gemini-cli or another framework.
