# Side-Effects Review — Answer a question in Telegram with one tap

**Version / slug:** `group-answer-a-question-with-one-tap`

**Change class:** capability — ladder: not applicable: no switch, it adds buttons to a message that goes out anyway, a tap is worth only the typed answer, and an unclear question stays text

## Three questions

1. **Harm removed, and how often:** on 27 December 2026 the questions that an agent had put to its owner in Telegram in the two weeks before were read: not one of them could be answered with a tap. Each answer had to be typed.
2. **Smallest change:** the agent already writes the exact replies at the end of its question. The server reads them and puts them under the message as buttons. A tap takes the way of a typed message. No new store, setting or address; 365 lines in, 25 out in the program.
3. **Left out on purpose:** Slack, where a button press has no way to the conversation yet and a separate change follows; questions without the usual heading; and buttons for a message that asks several things. They stay text.

## What is known and what is inferred

- Known: the rule was tried on the real messages with the heading since 14 December 2026. About one in three gets buttons. The author compared each of these with its text; every set of buttons matches the answers the text names. The others stay text.
- Known: the rule was then tried on older messages. The first version gave a few wrong or doubtful sets of buttons. After the correction those stay text, and all that keep buttons were read as correct.
- Known: some questions ask for a typed reply without the heading. They get no buttons by themselves.
- Not measured: how often the owner will tap. Two shares are counted from the message log: questions that carry answers (today none), and of those the ones answered by a tap. A tapped answer is recognised by its own kind of message number and the question it stands under.
- Inferred: a tap brings the message with the buttons it has at that moment. Telegram documents that a tap carries the message and that a message carries its buttons; it does not say in words that they are the current ones. The cards that exist already rely on it (`src/messaging/settledCard.ts`, the lifeline's forward of a tap).
- Not tried yet: a real tap in Telegram. The tests replace its network. It is owed, first on a throwaway agent and then once on each machine after the installation.

## What changes

- `src/messaging/answerButtons.ts` (new): reads the answers from the last "What I need from you" section, checks answers the agent names itself, and says which questions have been answered.
- `src/messaging/TelegramAdapter.ts`: puts the buttons on, handles the tap, and takes the buttons away when a typed message answers the question.
- `src/messaging/telegram-origin/` (three files), `src/core/TelegramRelay.ts`, `src/commands/server.ts`: a message another machine sends takes its buttons along, also when it is sent again later, and both histories name them.
- `src/server/routes.ts`: the reply route finds or checks the answers; the tap route hands the tapped words to the handler of typed messages.
- `src/messaging/settledCard.ts`, `src/messaging/shared/MessageLogger.ts`: one line and one field.
- `src/templates/scripts/telegram-reply.sh`: `--answer`, 1 to 4 times, and one line after sending that names the buttons or says there are none.
- `src/core/PostUpdateMigrator.ts`: the previous script is known, so existing agents get the new one; the paragraph about asks explains the buttons.

## 1. Over-block

No message is held because of its buttons. Named answers that do not fit (more than 4, the same twice, longer than 40 characters, a command or a stop word) leave the message as text, and the agent is told why. Forty characters is what a button on a phone shows; more than four answers belong in the text.

## 2. Under-block

A question whose answers are not certain gets no buttons: several questions in one message, an open alternative, or own words. A typed answer in other words ("yes, but only Tuesday") leaves the buttons, so a later tap can arrive as a second answer; the question is quoted with it.

## 3. Level-of-abstraction fit

In the one route every reply of a session to Telegram passes, so every session and every assistant has it.

## 4. Signal vs authority compliance

A tap carries no more than the same words typed. It counts only when the lifeline proved that it came from Telegram and only from the verified owner. What needs Face ID or the PIN still needs it. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model judgment. Fixed patterns read a form the agent is told to write, and in doubt there are no buttons. A plain message counts as the answer only when the question is the last thing the agent sent and the message is one of the offered answers, word for word; case and closing punctuation do not matter.

## 5. Interactions

- A message that already carries the buttons of a Work Board card keeps those and gets none of these.
- A reply to a question closes that question. A plain message closes a question only if that question is the last thing the agent sent and the message is one of its answers, word for word. After any later message of the agent, also a short progress note, the buttons stay. That is on purpose: a question that keeps its buttons although it was answered does no harm, a question wrongly shown as answered does. A tap then arrives as one more answer, with the question quoted.
- A long message that goes out in several parts has the buttons under its last part only.
- When Telegram refuses to add "You answered" (a message can hold 4,096 characters), only the buttons are taken away.
- The change "A reply can wait for the server to finish starting" also edits the script. This change is built on it and must land after it.

- "You answered" appears only after the server has taken the answer. After five seconds the pop-up says that the answer is on its way. If the server cannot take it, the owner is told and the buttons stay.
- Known: the server does not wait until the session has the answer. If the session cannot take it or cannot start, the question already says "You answered", and the owner gets the same line as for a typed message: it could not be delivered, please send it again. Waiting for the session could take minutes at a cold start.
- A tap that failed after it was written to the history is remembered only in memory. After a restart its buttons say "already answered"; typing still works.
- The tap route reports delivered, refused, failed or pending.

## 6. External surfaces

Buttons under Telegram messages, the pop-up after a tap and one line at the end of the answered message. The reply route also returns the answers it put on, or why there are none. The answer is visible in the group, as a typed answer in the same topic is today.

## 6b. Operator-surface quality

The buttons carry the exact words the message names, one per row. After a tap the message ends with "You answered: ..." and the buttons are gone.

## 6c. Delight the user

One tap instead of typing.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: the owner answers a question in Telegram with one tap. The Approve button of the Work Board is out: it needs a card and records an approval, and a plain question has neither. Failure prevented: a tap that reaches nobody, counts twice, or counts for another person. Guard: end-to-end cases go through the real reply route, the real Telegram adapter and the real tap route.

## 7. Multi-machine posture
machine-local BY DESIGN: The history a machine holds serves only to recognise an answer that was typed. Reason: the tapped message itself brings its buttons, and buttons that still stand mean an open question, so a tap also works after a conversation has moved. Only a typed answer that the new machine does not know can then be followed by a tap. When another machine sends the message, the buttons go with it: the machine that writes the message seals it complete, buttons included, and the sending machine passes the sealed text on without judging its parts. Read in the code, not tried between two real machines: a sending machine on the older version neither refuses nor holds the message because of the buttons. Until that machine has this version, a tap there does nothing and the owner types. On the older way between machines (a plain web call) an older machine puts on no buttons; the agent is then told so, and the history says the same. Both machines write down the answers that were really sent.

## Team posture
Who may see: unchanged. Who may act: only the verified owner can tap, because these questions are addressed to the owner; typed answers of other people keep working as today.

## 8. Rollback cost
Revert the commit. Buttons already sent then no longer answer. The history keeps one extra field that nobody reads.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no retry. A tap that did not arrive is not sent again by itself.

## Seen before

- **Searched:** the tap route, the Work Board buttons, the project questions of the Chief of Staff, the decisions in documents, the removed relay of terminal prompts, and open pull requests by title and branch
- **Found:** the way of a tap with its proof and its once-only claim, the edit of an answered message, and the handler of typed messages. All are reused.
- **Differs:** the existing buttons approve a card. A plain question has no card.

## Framework generality

The buttons are made in the server and in the shared script, so they are the same for every assistant. Slack is a separate change that follows; it is not dropped.

## Constitution check

Checked once on 27 December 2026, 12 notes. The corrected text was not checked again.

Corrected in the change:

- Words that only begin like an answer no longer close a question.
- Named answers that do not fit no longer hold the message, and a single one is allowed.
- A question this machine does not know, after a move or beyond 1,000 rows, can be answered (2 notes).
- "You answered" waits for the delivery.
- The tap route reports what happened instead of a blanket success.
- Taps are counted.

Explained:

- **Owner only:** these questions are addressed to the owner, and typed answers of others keep working as today.
- **Visible in the group:** a typed answer stands in the same topic just as visibly.
- **Limits:** 40 characters is what a phone button shows, and more than 4 answers belong in the text.
- **No ladder:** there is no switch, a tap is worth only the typed answer, and an unclear question stays text.
- **Slack:** a separate change that follows, not dropped.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change.

**Verdict:** CODE PASS on 28 December 2026, on the tested code e700d1e0. The reader had passed ee0a585b on 27 December 2026 and then found that a text pattern stood in the reply route, which a rule of this repository does not allow. The route now asks `answerButtons.ts`, and the reader read that difference.

Another independent reader had read an earlier version on the same day. What it found was repaired before the reading by Ladder Operations.

Must be repaired, and repaired:

- A message sent through another machine lost its buttons, while the agent was told they were on. The buttons now go with the message, and only buttons that were really put on are reported and written down.
- A typed "no" to a newer question without buttons closed an older one. A typed answer now counts only for the last thing the agent sent.

Notes, repaired as well:

- `Reply "yes" and which colour you want` got buttons. It gets none now.
- A long message in several parts had the buttons under every part. Now under the last one.
- A message too long for the added line kept its buttons. Now they are taken away.
- A late delivery that failed, together with the message about it, could end in an unhandled error. It is now written to the log.

Left as it is: a failed tap is forgotten at a restart (section 5).
