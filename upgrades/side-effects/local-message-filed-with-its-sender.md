# Local messages are filed with the sender's conversation: side effects

**Change class:** correction — corrects: observed: a reading of the program on 26 December 2026 showed that a local message was filed and confirmed before the program decided which conversation it belongs to — surface: the delivery of messages between agents on one computer

Tier 1. Runtime file: src/server/routes.ts, src/threadline/ThreadlineRouter.ts, src/threadline/StandingPeerSend.ts, src/threadline/ThreadLog.ts, src/threadline/ThreadlineReapRecovery.ts. Test file: tests/integration/threadline/local-message-has-one-thread.test.ts, tests/unit/threadline-standing-peer-send.test.ts.

- **Harm removed.** When two agents on one computer write to each other, the program filed and confirmed a message under the conversation it named, and only afterwards decided whether it belongs there. If it did not, the message was delivered in another conversation, while the first one already counted as answered. Read in the program on 26 December 2026.
- **Smallest change.** The program decides first and files afterwards. One function makes this decision for the filing and for the delivery. The author of a message is what its own signature proves, or else only the name it states.
- **Left out on purpose.** Messages from other computers, the direct route between agents, messages without a conversation, and who may answer whom. No check is loosened.
- **Over-block and under-block.** A conversation whose older entries stand under a name that looks like a key is not counted as the sender's own. An answer there then needs the ordinary check for messages to other agents.
- **Failure.** If the decision ends in an error, the sender gets an error and nothing is filed, so it can send again. If a conversation changes hands between the filing and the delivery, the delivery decides again, so the two can still differ in that moment.
- **Does the server wait?** The route makes the same decision once more before it answers. It reads local records only.
- **Layer and authority.** No authority changes. Who may answer whom stays as it is. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only messages between agents on one computer are concerned. Each computer decides for its own messages. Nothing new is shared.
- **External surfaces.** The local route for messages between agents, the record of a conversation, the confirmation of a delivery and the end of a waiting reply. A record entry can now carry the sender's stated name beside the proven key.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the delivery between agents on one computer, everything that reads a thread's record, and earlier changes of it, on main of 26 December 2026.
- **Found:** an earlier change of December keeps a thread with the signer who started it, and only decides at delivery. This change uses the same decision before anything is filed.
- **Not covered:** the direct route between agents and messages from other computers. They were read and are not changed here.

## Constitution check

One completed run, 113 standards, two possible points, both answered here. No code changed.

- **Older entries from before this change count although they carry no proof.** They are not taken as proof. The exception only decides whether an answer to the newest message may take the ordinary way. That message must be proven, the answer goes to nobody but its sender, and a block on that sender still stops it. The comparison accepts less than the one it replaces. Without the exception some conversations with older entries would need the stricter way once, only because its older entries were written before this change.
- **The conversation can change hands between the filing and the delivery.** Right, and the record names it under failure. The second decision stays on purpose, because a message must never be handed to a conversation that belongs to somebody else by then. In that short moment filing and delivery can still differ, as they can today for every moved message. The change removes the ordinary case and does not claim to remove this one.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli. The decision is made in the server before a session is started.
