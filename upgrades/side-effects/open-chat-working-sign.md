# An open chat shows that the agent is working: side effects

**Change class:** capability — ladder: not applicable: it shows one word from evidence the server already has, decides nothing, calls no model, and a revert takes it away

Tier 1. Runtime file: src/server/chatWorking.ts, src/server/routes.ts, src/server/mobileConversationRoutes.ts, src/server/mobileSlackRoutes.ts, src/server/AgentServer.ts, src/monitoring/HookEventReceiver.ts, src/core/SessionManager.ts, src/core/topicHistoryPull.ts, src/commands/server.ts, src/data/awareness/chat-change-feed.md, dashboard/console/chats.js. Test file: tests/unit/hook-event-receiver.test.ts, tests/unit/session-active-work.test.ts, tests/integration/topic-messages-before.test.ts, tests/integration/mobile-native-conversations.test.ts, tests/e2e/web-chat-durable-outbox-alive.test.ts.

- **Harm removed.** An open conversation in the web chat looks the same whether the agent is working on something or doing nothing. A person who has written a message cannot tell which of the two it is until an answer comes.
- **Smallest change.** One optional field on the newest page of a conversation, one small file that decides whether it is there, and one line on the page.
- **Left out on purpose.** Messages, their order and their checks, delivery, pins, unread marks, how often the page asks, who may read a conversation, and the list of conversations.
- **Over-block and under-block.** None. Nothing is refused that was allowed before.
- **Failure.** Every error in finding out ends without a sign. The history itself is still delivered.
- **Does the server wait?** A device that opens a conversation held by another computer can wait up to half a second longer for the history when that computer does not answer. Otherwise nothing waits.
- **Layer and authority.** No new authority. Whoever may read a conversation sees the sign, nobody else. A member of a team gets it for a conversation of the app only from the computer that answers. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that holds the conversation decides, and only its fresh answer counts. When another computer answers the page, it passes on the sign of the holder; if the holder is silent, there is no sign and the history still comes. One short read of a single row is added when a device asks for a conversation that another computer holds and no fresh answer of that computer is at hand. It waits at most half a second. A read by one computer from another never asks further.
- **External surfaces.** An open conversation in the web chat.
- **Rollback.** Revert the commit. Nothing is stored. A page or an app that does not find the field shows no line.
- LIVE: on with the installation, in the web chat; the apps show it with a later version of theirs

## Seen before

- **Searched:** how the project list tells working from waiting, what the reporting hooks of a session send, the existing look at a session, and an older unfinished draft for one program only.
- **Found:** the hooks already report the beginning or the end of a turn, though neither program was found to report both. The existing look at a session can fill the gap. The state in the project list mixes a hold by an agent with a wait for a person, so it is not used.
- **Used again:** the hook reports, the existing look at one session, the signed way in which computers ask each other for the rows of a conversation, and the tag that tells a page nothing has changed.
- **Differs:** the older draft had its own relay and its own protocol; none of it is carried over.
- **Honest limits:** after a turn has ended, a conversation can show no sign for up to ten seconds, also when the next message starts at once. A conversation of the app that is not stored on this computer yet is asked for only every fifteen seconds, so the sign can go out in between. The sign says that the session is working, not on what.

## Constitution check

One completed run on the record on 31 December 2026 at 14:54 Pacific, 113 standards, 5 possible points, all answered here:

- **Only Claude and Codex (Rule 30, Framework-Agnostic):** kept. For these two the server can tell a turn from the reports or from the screen of the session. For any other program it cannot yet, and shows nothing, so the conversation looks there as it does today. A guess would be worse than no line. Another program is added in the one file that decides.
- **No ladder for a new ability (Rule 72, Maturation Path):** kept. The line decides nothing, sends nothing, stores nothing and calls no model; there is no authority that could grow step by step. It is looked at after the installation at a fixed time, and a revert takes it away.
- **A report may be lost or come from a program inside the session (Rule 26, Verify the State, Not Its Symbol):** true, and bounded. A report counts for ten seconds; after that the session itself is looked at. A report for a session that has ended or was replaced never counts. A wrong line can therefore stand for ten seconds and changes nothing but the line.
- **Ten seconds (Rule 57, Judgment Within Floors):** kept. The number is not a judgment about the agent but the time after which old news is no longer shown. It fails to the quiet side: the sign can be missing for a moment after a turn has ended, which the paper names. Nobody is stopped, slowed or asked by it.
- **Half a second for the other computer (Rule 57, Judgment Within Floors):** kept. The person waits for the history of the conversation, and the sign may not hold it back longer than that. A later answer is not lost, because the next look asks again. No messages are lost by it.

## Framework generality

Claude and Codex sessions, on the web chat for conversations of the app, of Telegram and of Slack. Slack keeps its narrower rule: only the owner sees it. A session of any other program shows nothing.
