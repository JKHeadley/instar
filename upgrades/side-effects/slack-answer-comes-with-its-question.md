# A short answer in a Slack thread comes with the message it answers: side effects

**Change class:** correction — corrects: observed: on 30 December 2026 the installed Slack path was run with an invented channel; a short answer in a thread reached the session without the opening message of the agent it answered, both times — surface: a person who answers a message of the agent in a Slack thread

Tier 1. Runtime file: src/messaging/slack/SlackAdapter.ts, src/core/platformMediaForSession.ts, src/commands/server.ts, src/core/SlackForwardBridge.ts, src/core/PendingInboundStore.ts, src/core/SessionRouter.ts, src/core/deviceClientWording.ts. Test file: tests/unit/slack-conversation-recovery-history.test.ts, tests/e2e/slack-short-answer-keeps-its-question.test.ts.

- **Harm removed.** A person answers a message of the agent in a Slack thread with one word. The session reads that word alone, and the message it answers is missing. The history file beside it held that message only while nothing else had been written in the channel; after 31 other messages it was gone there too. The agent then has to guess or ask back.
- **Smallest change.** When the first message of the thread was written by the agent, up to 300 characters of it stand in front of the answer, in the form that Telegram answers already use. It comes from the history the server holds. If it is not there, Slack is asked once, for at most two seconds.
- **Left out on purpose.** Only the first message of a thread is quoted, not a later one in the same thread, because Slack does not say which of them was meant. A message by somebody else is not quoted. Routing, commands, approvals and the text of the person stay as they are. No setting and no store.
- **Over-block and under-block.** Over-block: nothing is held back for good. An answer can wait up to two seconds when Slack has to be asked, and the next message in the same channel waits behind it. Under-block: an answer to a later message of the thread gets the quote of the first one.
- **Failure.** If Slack does not answer, refuses or has no such message, the answer arrives without the quote, as today. The same holds if masking a secret in the quote fails. The lookup is not tried again.
- **Does the server wait?** Only the messages of that one channel, two seconds at most for each lookup. Other channels go on; a case shows it.
- **Layer and authority.** The quote is material for the session and never a yes or an order. Commands and approvals are read from the text of the person alone, before the quote is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** When a message is passed on to another computer, the number of its thread travels with it, and that computer looks up the first message itself. An older computer in between does not know that field: in a channel that has one session for everything, the answer then arrives without the quote, as today.
- **External surfaces.** The session reads one more line in front of the answer. The person sees nothing new in Slack. One more reading request to Slack for each answer whose thread opened before the history the server holds. The quote comes from the same channel as the answer and goes only to the session that serves this channel, so nobody reads more than before.
- **Rollback.** Revert the commit. No store and no setting is touched; a waiting message that carries the new field is read by the older program as before.
- LIVE: on with the installation; the look with an invented channel is repeated on the installed program

## Seen before

- **Searched:** how Telegram answers carry the message they answer, how Slack threads are read for the history, and how a message is passed on to another computer.
- **Found:** Telegram answers have carried this quote since December. The Slack path knew the thread, but used it only for the history file.
- **Reused:** the same form of the quote, the history the server holds, the existing reading of a thread, the masking of secrets and the envelope that travels with a passed-on message.
- **New:** one lookup of the first message, one order of building per channel, and one field in the envelope.

## Constitution check

The check was run once on this record on 30 December 2026, against 113 standards. It named five points. None changed the code; two facts were added to the text.

- **Never silently cut data: 300 characters.** The cut is not silent: a shortened quote ends with "…", so the session sees that something is missing. It is the length that Telegram answers already use. The limit is real all the same: if the question stands at the end of a long message, the quote may not hold it. The session is still told to read the history file, as before.
- **Judgment within floors: one lookup, two seconds.** The person's answer must not wait for Slack. After two seconds it goes on without the quote, which is what happens today every time. A later delivery of the quote would reach the session after it has begun to answer.
- **Boundaries come from governance: messages of others are not quoted.** This is a limit of this repair, not a rule about who may read what. The form says "your earlier message", which would be false for somebody else's words. What others wrote stays in the history file as before.
- **An agent serves a team: who receives the quote.** The quote goes only to the session that serves the same channel, and it comes from that channel. Everybody who can read the answer there can read the message above it. No access is widened. This sentence was added to the external surfaces.
- **Live proof before done.** Right: no real Slack message was sent, and the text says so. The look of 30 December, with the installed program and an invented channel, is repeated after the installation.

## Framework generality

The same for claude-code, codex-cli, gemini-cli or another framework: the quote is plain text in front of the answer, added before any framework is reached.
