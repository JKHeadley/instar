- **Harm:** whoever has several open questions answers one, goes back to the list, looks for the next and opens it. The page also gave no sign whether the answer had arrived before one went away.
- **Smallest change:** in the Inbox view an open question gets one more button above the field: "Send and next", or "Send and return" for the last one. The page moves on only when the answer was delivered.
- **Left out on purpose:** the ordinary Send stays and does not leave the conversation. The list of questions, its order and the way a message is sent and saved stay as they are.

# Side-Effects Review — Group: send and next: answer open questions one after the other

**Version / slug:** `group-send-and-next`

**Change class:** capability — ladder: not applicable: one button on a page the person taps, nothing acts by itself and there is no level of trust to climb

## Summary of the change

chats.js reads the open questions in the order shown, sends through the saved messages as before and moves on when the matching answer is delivered. chats-model.js keeps the state of a delivery beside its words. needs-strip.js hands over the words of each question, so that the next one can be named also when its conversation is missing from the list.

## Composition

The single member is upgrades/side-effects/send-and-next.md, with its plain record upgrades/side-effects/send-and-next.eli16.md and its release fragment upgrades/next/send-and-next.md.

## Decision-point inventory

One, by fixed rules: was this answer delivered? The number of the request and the conversation must match. No text is interpreted and no model is asked.

## 1. Over-block

Where it is not clear which question a conversation belongs to, the button is not offered. Send works as always.

## 2. Under-block

None known. Without a confirmed delivery the page never moves on.

## 3. Level-of-abstraction fit

Simplest sound route: the page that holds the text and sees the delivery.

## Framework generality

The page speaks with the server, not with a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

## 4. Signal and authority

None beyond the page. The button sends what the person wrote, once, and changes the address in the browser. It approves and closes no question. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

It stands on the repair that lets a plain Telegram text count as delivered. A stop or pause word empties the field and stays, without a warning. An answer that is still on its way shows "Sending…".

## 6. External surfaces

In the Inbox view, above the field of an open question: one line that names the next conversation, and one button over the full width. The ordinary Send is drawn quiet beside it.

## 6b. Operator-surface quality

The new button stands directly above the field, over the full width, 48 pixels high. The line above it names the next conversation. A refusal says what happened and that the text is still there. No id and no command is shown, and nothing runs off the side at 390 or 1280 pixels.

## 6c. Delight the user

Whoever has several questions answers them in a row and never wonders whether the last answer arrived.

1. Clear visual hierarchy: the question, then what comes next, then the button, then the field.
2. One obvious next action: the full-width button is the only filled one; Send is quiet beside it.
3. Calm spacing and type: the line uses the type of the other small lines on the page.
4. No internal ids or raw formatting: plain words only.
5. Polish matched across surfaces: phone and computer show the same line and the same button.

The pictures come from the real page in a real browser, against a small server with invented conversations.

- Before: upgrades/side-effects/shots/send-and-next/before-390.png

![Before. Phone](shots/send-and-next/before-390.png)

- Before: upgrades/side-effects/shots/send-and-next/before-1280.png

![Before. Computer](shots/send-and-next/before-1280.png)

- After: upgrades/side-effects/shots/send-and-next/after-draft-390.png

![After. Phone](shots/send-and-next/after-draft-390.png)

- After: upgrades/side-effects/shots/send-and-next/after-draft-1280.png

![After. Computer](shots/send-and-next/after-draft-1280.png)

- After, waiting for the delivery: upgrades/side-effects/shots/send-and-next/after-waiting-390.png

![After, waiting for the delivery. Phone](shots/send-and-next/after-waiting-390.png)

- After, waiting for the delivery: upgrades/side-effects/shots/send-and-next/after-waiting-1280.png

![After, waiting for the delivery. Computer](shots/send-and-next/after-waiting-1280.png)

- After, not sent: upgrades/side-effects/shots/send-and-next/after-refused-390.png

![After, not sent. Phone](shots/send-and-next/after-refused-390.png)

- After, not sent: upgrades/side-effects/shots/send-and-next/after-refused-1280.png

![After, not sent. Computer](shots/send-and-next/after-refused-1280.png)

- After, the next one named by a long question: upgrades/side-effects/shots/send-and-next/after-longnext-390.png

![After, the next one named by a long question. Phone](shots/send-and-next/after-longnext-390.png)

- After, the next one named by a long question: upgrades/side-effects/shots/send-and-next/after-longnext-1280.png

![After, the next one named by a long question. Computer](shots/send-and-next/after-longnext-1280.png)

## 7. Multi-machine posture

The order comes from the list this browser shows, which covers all machines the page can read. Nothing is stored on a server.

## 8. Rollback cost

Revert the commit. No stored data changes.

## Conclusion

Several questions can be answered in one go, and the page never leaves before an answer has arrived. Nothing was counted. The way back to the list and into the next question was seen on the page.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One tap sends once. There is no loop and no timer that sends.

## Evidence pointers

tests/unit/console-chats-page.test.ts. Nothing was counted. The way back to the list and into the next question was seen on the page.

## Seen before

- **Searched:** the page, the list of open questions, the saved messages, and earlier changes.
- **Found:** the list of questions already hands its links to the page, in the order shown; the saved messages already report whether one was accepted.
- **Not a repeat:** main has no such button; seven new cases show it.
- **Honest limit:** shown in a real browser with invented answers, not on a live agent yet.

## Constitution check

One completed run, 113 standards, three possible points, answered here; the code stays.

- **"Not applicable" on the ladder.** The ladder is for abilities that act by themselves and earn more trust step by step. This button sends one answer that a person has just written, when that person taps it, as Send already does. It decides nothing, so there is nothing to be promoted. That a tap is needed is not used as an excuse for something that otherwise acts alone: there is no such part.
- **Nothing is counted.** Right, and the record says so. Whether an answer was delivered is not left to impression: each answer has its own state on the page (sending, delivered, refused, not known), and the cases check each of them. How often the button is used is not measured; we do not claim that it saves time.
- **Whose question is shown.** The words of a question come from the same answer of the server that fills the "Needs you" list on this page, after the same choice of rows. Whoever does not get a question there does not get its words here either. No new request is made and no conversation is opened to find a name.

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code

1. The composer part of chats.js was read whole, with the lines of chats-model.js and every place that refreshes the question: the list of saved messages, new rows of the history and the events of a delivery.
2. The page moves on only when the delivery is confirmed, the text is unchanged and the person is still on the same question. A double tap sends once. A changed text is never emptied or sent as the saved one.
3. On a refusal the text and the place stay, with "Retry". On an unknown delivery the page stays, says so and sends nothing more. While an answer is on its way it says "Sending…". A stop or pause word empties the field and stays, without a warning.
4. A first reading sent the change back: with the real answer to a Telegram text it would never have moved on. That is repaired by the change this one stands on. The later versions were read as well: a quieter Send, and the question as the name of the next conversation when that is missing from the list. It is put in as plain text, so the words of a question can never become part of the page; an empty one falls back to "Next question". The reader ran no tests.

**Pictures reviewed (Dashboard Makeover, which did not write the change):** before-390.png, after-draft-390.png, after-waiting-390.png, after-refused-390.png, after-longnext-390.png, before-1280.png, after-draft-1280.png, after-waiting-1280.png, after-refused-1280.png and after-longnext-1280.png, opened by the reviewer of the pictures on 27 December 2026: PASS. A first look asked for a quiet Send beside the main action; it is there. In the last look a question of 120 characters stands readable in three lines at 390 and two at 1280, with the draft and both buttons in view. The conversations in them are invented.
