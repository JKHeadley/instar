- **Harm:** a session that starts needs a while. A Telegram message that came in that time did not reach the agent. At a first start the person read "Session is still starting up — please wait a moment.", waited as asked, and nothing came. After a session had ended, or when a conversation had become too long, they read that the message was not delivered and had to send it again.
- **Smallest change:** such a message is kept in order and handed over when the start is over, after the first message of the session itself is in. All starts end in one place, so the hand-over sits there. No setting, no stored form and no timer that runs all the time.
- **Left out on purpose:** What waits is held in memory: if the server itself ends during the start, it is as before. A start that never ends never hands over. A tapped answer, a message from the app and the repeat by the server itself get the same answer as before. Slack has another way into a session and is not touched.

# Side-Effects Review — Group: a message written while the session is starting reaches that session

**Version / slug:** `group-kept-at-start`

**Change class:** correction — corrects: observed: in a trial with invented people a Telegram message that came while the session of its conversation was starting was answered with "Session is still starting up" and never reached the session — surface: a person who writes again while the agent is waking up gets an answer to that message too

## Composition

The single member is upgrades/side-effects/kept-at-start.md, with its plain record upgrades/side-effects/kept-at-start.eli16.md and its release fragment upgrades/next/kept-at-start.md.

## Summary of the change

A Telegram message that came while the session of its conversation was starting did not reach that session. It is now kept in order and handed over when the start is over. Tier 1.

## Decision-point inventory

*(none)* — no decision point changes: who may write, what counts as a stop, and when a session starts are decided as before.

## Two messages in a row

A person asks which lantern is blue. The session starts. Ten seconds later they ask which one is green. They read that the session is still starting. Then the session gets the first question, and after it the second one.

## 1. Over-block

While a start is under way, only the first message that comes is answered with the line about waiting; the later ones wait without a word. Before, each one got a line: about waiting at a first start, otherwise that it was not delivered.

## 2. Under-block

A message whose text the server changes on the way, for example one that begins with an empty line, can be read twice: once in the recent conversation and once typed. The other way round it would be lost.

## 3. Level-of-abstraction fit

The list stands beside the mark that says "this conversation is starting", because every start, whoever began it, takes that mark away at its end.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

A new session is given the recent conversation to read. A waiting message that stands there in full, by its number, is not typed again. If the session would get more than the words of the person, such as a file, a quoted question, the note that it may be a stop, or the name of an agent that signed it, it is typed all the same. A message written before a stop of the conversation is not handed over.

## 6. External surfaces

Telegram only. One new line to a person, for the case that a message waited and then could not be handed over. It asks them to send it again.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — no screen changes; a message that did not reach the agent is answered

## 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. What waits belongs to a session that is starting on the same computer. If the conversation is moved, the start on the new computer has its own list.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 6 findings. None changed the text or a line of the program.

- Nothing that mattered is silently lost, what waits is gone if the server itself ends during the start: this is so today for every such message, and stays so for that one case. The change ends the loss in all the others. A store for it would be a second mechanism, and no such loss is known.
- Accepted Intake Must Drain, a start that never ends: today the message is lost at once; with the change it waits. The person is not left without a word: the existing notice for messages without an answer waits up to five minutes for a start and then speaks. Ending a start that hangs is a different repair and not in here.
- Always a Multi-Machine Entity, a list on each computer: a start runs on one computer, and what waits is handed over there when that start ends. If a session has to be started for it, the check which computer serves the conversation runs first, as for any message.
- Bounded Blast Radius, no upper limit for the list: it holds only what people write into one conversation during one start, and a message sent twice is held once.
- The Person Decides, the request to send the message again: it comes only when the hand-over itself breaks with an error. Whether the text was typed is then not known, and a second try by the program could give it twice.
- Judgment Within Floors, one line about waiting for a start: several messages in a row would otherwise get the same line each time. Whoever waits longer still hears something: the existing notice for messages without an answer does not depend on this line.
- Simplest Robust Route: one list beside a mark that exists already. No setting, no store, and no timer that runs all the time.

## Conclusion

Whoever writes while the agent is waking up is heard.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change repeats nothing by itself: a message that waited is taken off the list before it is handed over. If a start fails, a waiting message starts the session once more, and each such start uses up at least one waiting message. No registered class names this fault.

## Evidence pointers

tests/e2e/telegram-message-during-start.test.ts.

## Seen before

- **Searched:** the ways of iMessage, Slack and the queue for moved conversations into a starting session, and earlier changes to them.
- **Found:** the queue for moved conversations waits for a start, but it exists only with several computers and does not look at what the session has read already. iMessage has its own list for each person.
- **Reused:** the mark that a conversation is starting, the question whether the first message is in, and the way a message is typed into a session.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

The code and this package are read together, before the change is issued, by a session that did not write them.
