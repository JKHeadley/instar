# A message waits for a starting session's own first message: side effects

**Change class:** correction — corrects: observed: on 2026-12-22 and 2026-12-23 the first message of another agent stayed unsent in a session that was still starting, because the next message was typed in before it — surface: when another agent sends two messages in a row, both arrive

Tier 1. The wait is in src/threadline/ThreadlineRouter.ts. The question "is the first message in" is passed through src/messaging/types.ts, src/messaging/MessageDelivery.ts, src/messaging/messageDeliveryTmuxOps.ts and src/core/SessionManager.ts, which reads the record that already exists. Test files: tests/unit/ThreadlineRouter-peer-place.test.ts and tests/unit/message-delivery-tmux-ops-wiring.test.ts.

- **Harm removed.** Two cases in two days on one computer: once both messages were answered about 7 minutes late, once the first message was never sent. That the early text causes it fits both timelines and is not proven by an experiment.
- **Smallest change.** One wait at the one place where the router types into a running session. No new setting, no new stored state.
- **Which setting removes it.** None.
- **Left out on purpose.** Messages between sessions of the same agent, and a repair for a first message that is already stuck.
- **Why not refuse.** A refusal at this place makes the router start a second session for the same conversation.
- **Over-block.** If a first message never goes in, each later message to that session waits 30 seconds before it is typed. Nothing is refused.
- **Under-block.** A session that needs more than 30 seconds to start can still show the old fault. The longest start in the two cases took about 10 seconds.
- **When the first message counts as in.** After its Enter, not after its paste. In a Codex session it also counts as in once it is stored in the queue that types messages in order. A first message that was held because a dialog opened no longer counts as waiting, so a later message is typed at once, as before.
- **Who waits.** Only that message. The other agent already has its receipt, and other messages and sessions go on. Every quarter of a second one small file is read.
- **Session ends during the wait.** The next step checks that the session is alive and otherwise starts one, as before.
- **Server restart during the wait.** The waiting message is in memory only, for at most 30 seconds. A restart in that time loses it without a notice. Its entry in the record of accepted messages stays open, so a copy sent again by the other agent is accepted and not taken for a duplicate.
- **Order.** Two waiting messages are typed in the order in which they came.
- **Layer and authority.** The router already chooses between a running and a new session. No new authority to refuse. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by nature: it concerns text typed into a session on this machine.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the router and of the delivery code, open and merged pull requests about a pending first message, and the records of both cases.
- **Found:** the check that presses no Enter when the first message is not visible in the input box, and the per-session queue that keeps two messages from mixing while one is being sent.
- **Differs:** the check only stops a wrong Enter and leaves the message unsent. The queue starts with the first message's paste, so it does not see a message that comes before that.

## Constitution check

One run on this record, completed, two possible violations.

- **Judgment Within Floors, the 30 seconds and the quarter second.** The limit does not refuse anything: after it the message is typed exactly as today. It exists so that a first message that never goes in cannot hold later ones for good. The value is three times the longest start in the two cases, about 10 seconds. A session that starts more slowly keeps today's fault, and that is stated above. The quarter second is only how often the note is looked at. Nothing here weighs meaning, so there is no judgment to hand over.
- **Self-Hosting, a waiting message is lost when the server restarts.** True for at most 30 seconds per waiting message, and now said plainly above and in the plain record; the first draft compared it with another case that is in fact stored. A stored queue would be a second mechanism for a case never seen, so it is left out. A copy sent again is accepted.

## Framework generality

The wait goes through the shared path and is framework-agnostic. `ThreadlineRouter` asks `isFirstMessagePending`, and `SessionManager` answers from one stored record. The place that starts an interactive session writes that record before the first message is typed, for claude-code, codex-cli and gemini-cli alike, with no branch on the framework.

What differs is only when the record is cleared. For Claude Code and Gemini CLI that is after the Enter. For Codex CLI it is after the Enter as well, or as soon as the message is stored in the queue that types messages in order. Nothing in the wait is specific to Claude, and it reads no screen text.

Not shown: no test here starts a real session of any framework. The tests use the real record store and a stand-in for the terminal.

