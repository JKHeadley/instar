- **Harm:** A person answers a message of the agent in a Slack thread with one word. The session reads that word alone, and the message it answers is missing. The history file beside it held that message only while nothing else had been written in the channel; after 31 other messages it was gone there too. The agent then has to guess or ask back.
- **Smallest change:** When the first message of the thread was written by the agent, up to 300 characters of it stand in front of the answer, in the form that Telegram answers already use. It comes from the history the server holds. If it is not there, Slack is asked once, for at most two seconds.
- **Left out on purpose:** Only the first message of a thread is quoted, not a later one in the same thread, because Slack does not say which of them was meant. A message by somebody else is not quoted. Routing, commands, approvals and the text of the person stay as they are. No setting and no store.

# Side-Effects Review — Group: a short answer in a Slack thread comes with the message it answers

**Version / slug:** `group-slack-answer-comes-with-its-question`

**Change class:** correction — corrects: observed: on 30 December 2026 the installed Slack path was run with an invented channel; a short answer in a thread reached the session without the opening message of the agent it answered, both times — surface: a person who answers a message of the agent in a Slack thread

## Summary of the change

The adapter gets one function that finds the first message of a thread and gives it back only if the agent itself wrote it. The session text is built in one place, for a running and a starting session alike, and per channel in the order of arrival. The number of the thread travels in the envelope when a message is passed on or has to wait.

## Composition

The single member is upgrades/side-effects/slack-answer-comes-with-its-question.md, with its plain record upgrades/side-effects/slack-answer-comes-with-its-question.eli16.md and its release fragment upgrades/next/slack-answer-comes-with-its-question.md.

## Decision-point inventory

Is there a quote? Only if the first message of the thread was written by the agent and is not a line it posted for a person. Is Slack asked? Only if the message is not in the history the server holds, and once. No decision about who may write, or what is carried out, changes.

## 1. Over-block

Nothing is blocked. An answer, and the next one in the same channel, can wait up to two seconds while Slack is asked.

## 2. Under-block

The first message of the thread is quoted even if the person meant a later one. A message that was sent with buttons is quoted by its short fallback text. An older computer in between passes no thread number for a channel that has one session for everything, so no quote. Every answer in an old thread asks Slack again.

## 3. Level-of-abstraction fit

Simplest sound route: The place where the session text of a Slack message is put together. The history file stays what it is, a file the session has to open; a short answer needs its question beside it.

## Framework generality

The same for claude-code, codex-cli, gemini-cli or another framework: the quote is plain text in front of the answer, added before any framework is reached.

## 4. Signal and authority

The quote is material for the session and never a yes or an order. Commands and approvals are read from the text of the person alone, before the quote is added. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call is added. What the answer means is judged by the session, now with the question before it.

## 5. Interactions

The limit of 500 characters, above which a message is written to a file, is decided before the quote is added, so a short answer stays in line. Secrets in the quote are masked by the same function as in every incoming message. Signs that Slack reads as a mention or a link are made harmless.

## 6. External surfaces

The session reads one more line in front of the answer. The person sees nothing new in Slack. One more reading request to Slack for each answer whose thread opened before the history the server holds. The quote comes from the same channel as the answer and goes only to the session that serves this channel, so nobody reads more than before.

## 7. Multi-machine posture

When a message is passed on to another computer, the number of its thread travels with it, and that computer looks up the first message itself. An older computer in between does not know that field: in a channel that has one session for everything, the answer then arrives without the quote, as today.

## 8. Rollback cost

Revert the commit. No store and no setting is touched; a waiting message that carries the new field is read by the older program as before.

## Conclusion

The session reads a short answer together with the message it answers. The look on 30 December 2026 used the installed program and an invented channel. How often real answers were affected was not counted.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One lookup for one message, not tried again. No timer and no loop is started.

## Evidence pointers

tests/unit/slack-conversation-recovery-history.test.ts, tests/e2e/slack-short-answer-keeps-its-question.test.ts. The look on 30 December 2026 used the installed program and an invented channel. How often real answers were affected was not counted.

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

## Second-pass review

**Reviewer:** Telegram Parity read the code on 30 December 2026, in four versions; the package goes to a second reader, Dashboard Makeover, who wrote no line of it.

**Verdict:** PASS on the code for head 71bcfb7e44862f76ea3ec1be03549c9b4898ff8d. The present head d7a1dd03835ac5190d754fc0a5e29848175a4d09 adds one test file to it and changes nothing else, compared by program.

1. The first version had two faults, both repaired: words of a person that the agent had posted for them were quoted as the agent's own, and two quick answers could change places while Slack was asked.
2. About twenty lines of the repair follow the reader's own proposal, and the end-to-end test was written by the reader. For these the second reader is the one who counts.
3. The reader ran the server's own dispatch on the base and on the head, with eight invented situations: opener in the history, 31 messages in between, opener only at Slack, opener by another person, the person's own words posted from the phone and from the browser, and two quick answers with a slow and with a failed lookup. On the head all eight came out right.
4. Checked besides: a failed lookup never holds the answer back, a message that waits keeps the number of its thread, and commands and approvals still read only the person's own text.
