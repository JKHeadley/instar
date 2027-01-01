- **Harm:** an approval card in Telegram named the tool instead of saying what would happen, asked the owner to type a code, and ended with a line that the answer does not prove who gave it. This was seen on 30 December 2026. An owner cannot decide well on words like these, and typing a code on a phone is slow.
- **Smallest change:** each request is one message: a sentence that says what the agent would like to do, its reason in quotation marks, and two buttons, Approve and Not now. One function writes the words for every kind of request. The checks behind a yes stay as they were.
- **Left out on purpose:** Slack has no buttons yet, so there the same words still come with a typed answer. A phone that is set up for approvals keeps its step with Face ID. A tap that reaches a computer which is not in charge at that moment is answered with "tap again in a minute". Three open requests are the limit; a further one goes back to the agent. A single mail or note over 200 characters, or a call with nested values, cannot be approved once from a card and goes back to the agent; before, it could. The follow-up for this is S2665, planned for 10 January 2027. A sign-in still gets a card. It names the site, as the agent gives it, says that Instar cannot check it, and does not show what is typed. A text change of a pull request and a signing step cannot be asked again by a tap. The deletion of a conversation that the computer in charge does not know also goes back to the agent. The older request to let the agent start its own work cards alone goes back to the agent, because the server always refused it after the yes; the newer request with the exact list of cards works as before. After a yes to one action the card says "Approved.", because the server does not see what the call did.

# Side-Effects Review — Group: an approval is a plain sentence with two buttons

**Version / slug:** `group-an-approval-is-a-plain-sentence-and-two-buttons`

**Change class:** correction — corrects: observed: on 30 December 2026 an approval card in Telegram showed a technical name, asked the owner to type a code of six characters and said that the answer proves nothing — surface: the approval cards of the agent in Telegram

## Summary of the change

requestCard.ts writes the words and the buttons for all kinds. AccountPathService opens the request, sends the card, takes the tap and changes the card afterwards. accountPath.ts holds the checks for a tap. The runtime asks the session for the reason and tells it the answer. TelegramAdapter only sends and edits.

## Composition

The single member is upgrades/side-effects/an-approval-is-a-plain-sentence-and-two-buttons.md, with its plain record upgrades/side-effects/an-approval-is-a-plain-sentence-and-two-buttons.eli16.md and its release fragment upgrades/next/an-approval-is-a-plain-sentence-and-two-buttons.md.

## Decision-point inventory

No model decides. A tap counts when it comes from the owner's own account, on exactly that card, in that chat, once, before it expires, and while the owner's first agreement stands. These are exact comparisons.

## 1. Over-block

A session that asks for a one-time action must give a reason, and for an unknown tool also the action and its target. Without them no request is opened. After "Not now" the same request is possible again after a day and only with a new reason. The owner can bring it back sooner with one tap on the card, once.

## 2. Under-block

The reason is the agent's own sentence, and the program cannot check that it is true. It stands in quotation marks, and every value of the call stands under an action the program has no words for. Whether the agent named the most telling field as the target cannot be proved.

## 3. Level-of-abstraction fit

Simplest sound route: the one place that already opens and settles requests for approval. A second one beside it would let two answers disagree.

## Framework generality

The card and its checks lie in the server and do not depend on the engine: they are the same for claude-code, codex-cli, gemini-cli and pi-cli. An engine only makes the call and is told to give a reason.

## 4. Signal and authority

No new authority for the agent. The owner answers what they could answer before by typing. A kind that only a phone with Face ID may approve stays there and gets no button. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A request that is answered on the phone changes its card in the chat too, and the other way round. Two identical calls share one request. When the same request comes from two conversations, the first one hears the answer by itself. Ending a sharing needs no card, as landed just before; taking back the trust in another agent joins that rule.

## 6. External surfaces

The approval cards in Telegram, the same words in the app, on the dashboard and in Slack, and one line on the dashboard that points to the card. **What a card can say** is written by one function for every kind of request; all of them were read by the session that looks after the owner's wishes. **What is never on it:** a code, a name from inside a program, a password or key. **What a tap proves** is said once and plainly in the first question, before the owner agrees to approvals in this chat: the agent may be able to use the same account, so this is less secure than Face ID on the phone. **Where it stands:** in the conversation the request came from. Where others read along, only "I need a decision from you." stands there. **Afterwards** the same message changes to "Approved.", "Not approved. Nothing was changed.", "No longer needed." or "Not answered in time. Nothing was approved.", and where nothing was granted its first sentence stays above the result. A declined card keeps one button, "Ask me again", for a day.

## 6b. Operator-surface quality

The surface is one message in Telegram. The action comes first: one sentence, the reason, two buttons. Nothing technical, no code and no name from inside a program stands on it. At the width of a phone the sentence and both buttons are visible without scrolling. On the dashboard one line changes: it points to the card and its two buttons instead of a typed answer; nothing else on that page moves.

## 6d. Operator actions

Approve and Not now are both on the card and equally easy to reach. Not now changes nothing and needs no reason. Where the card then shows "Ask me again", one tap within a day brings both buttons back; some kinds of request do not offer it. The way back is named on a lasting permission: "You can take this back at any time."

## 6c. Delight the user

Before, the page showed a code, the name of a tool and its raw fields. Now it says in words what the agent would like to do and why, and where to tap.

1. Clear visual hierarchy: the heading, one line on what to do, then the request. The code is gone from the heading.
2. One obvious next action: tap Approve or Not now on the card in Telegram.
3. Calm spacing and type: the card, its colours and its sizes stay as they were.
4. No internal ids or raw formatting: the tool name, the field names and the code no longer stand there.
5. At the width of a phone every line wraps and nothing is pushed off the side.

The approvals on the permission page of an invented agent. Phone

- Before: upgrades/side-effects/shots/an-approval-is-a-plain-sentence-and-two-buttons/before-allowed-390.png

![Before: an invented request on the permission page. Phone](shots/an-approval-is-a-plain-sentence-and-two-buttons/before-allowed-390.png)

- After: upgrades/side-effects/shots/an-approval-is-a-plain-sentence-and-two-buttons/after-allowed-390.png

![After: an invented request on the permission page. Phone](shots/an-approval-is-a-plain-sentence-and-two-buttons/after-allowed-390.png)

The approvals on the permission page of an invented agent. Computer

- Before: upgrades/side-effects/shots/an-approval-is-a-plain-sentence-and-two-buttons/before-allowed-1280.png

![Before: an invented request on the permission page. Computer](shots/an-approval-is-a-plain-sentence-and-two-buttons/before-allowed-1280.png)

- After: upgrades/side-effects/shots/an-approval-is-a-plain-sentence-and-two-buttons/after-allowed-1280.png

![After: an invented request on the permission page. Computer](shots/an-approval-is-a-plain-sentence-and-two-buttons/after-allowed-1280.png)

## 7. Multi-machine posture

Only the computer in charge opens a request and takes an answer, as before. A tap that arrives at another one says that the owner should tap again in a minute. The answer returns to the conversation the request came from.

## 8. Rollback cost

Set `trustJourney.telegramApproveTap` to false and restart: cards take a typed answer again. Or revert the commit; open requests stay readable for the older version, which closes those it does not know.

## Conclusion

An owner can read what they agree to and answer with one tap, and the checks behind that answer are the same as before. Every kind of request that can reach a person was listed from the code, and each has an invented sample. The list has 32 pictures at the width of a phone, drawn by the program itself: the requests, the first question, and what a card becomes afterwards. Six of them bring no card at all. A new kind without a sample makes a test fail, and so does a sample about another agent that the real tool would not take: reading the pictures found one such sample, for deleting a conversation, and the test then found a second one. These are drawings, not screens of Telegram; the first real card is looked at after the installation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One answer uses up a card. A card expires as before. "Not now" ends the request and no program asks again by itself. Where the card shows "Ask me again", the owner can tap it once within a day; that approves nothing, and a second "Not now" is final for its day. At most three requests are open.

## Evidence pointers

tests/e2e/app-approval-disclosure-alive.test.ts, tests/e2e/approval-request-delivery-lifecycle.test.ts, tests/e2e/pr-description-route-alive.test.ts, tests/e2e/trust-account-path-alive.test.ts, tests/e2e/trust-app-approval-alive.test.ts, tests/integration/pr-description-diff-card-routes.test.ts, tests/integration/trust-account-path-routes.test.ts, tests/integration/trust-app-approval-routes.test.ts, tests/integration/trust-approve-tap-routes.test.ts, tests/integration/trust-governed-effects-routes.test.ts, tests/integration/trust-raise-refusal-routes.test.ts, tests/unit/TelegramAdapter.test.ts, tests/unit/agent-links.test.ts, tests/unit/agent-work-cards-trust.test.ts, tests/unit/app-approval-disclosure-boundaries.test.ts, tests/unit/approval-request-delivery.test.ts, tests/unit/bound-board-policy-approval-service.test.ts, tests/unit/mobile-session-terminal.test.ts, tests/unit/mobile-trust-approval-routes.test.ts, tests/unit/telegram-approve-tap-transport.test.ts, tests/unit/trust-journey-account-path-service.test.ts, tests/unit/trust-journey-approve-tap.test.ts, tests/unit/trust-journey-change-a.test.ts, tests/unit/trust-journey-device-approval.test.ts, tests/unit/trust-journey-governed-effects.test.ts, tests/unit/trust-journey-task-step.test.ts, tests/unit/trust-request-card.test.ts. Every kind of request that can reach a person was listed from the code, and each has an invented sample. The list has 32 pictures at the width of a phone, drawn by the program itself: the requests, the first question, and what a card becomes afterwards. Six of them bring no card at all. A new kind without a sample makes a test fail, and so does a sample about another agent that the real tool would not take: reading the pictures found one such sample, for deleting a conversation, and the test then found a second one. These are drawings, not screens of Telegram; the first real card is looked at after the installation.

## Seen before

- **Searched:** every place that opens a request for approval, every text such a request can show, the typed answer, the older single button for pull requests, the app, the dashboard, and open pull requests.
- **Found:** the button for pull requests already had the right checks: the exact card, the owner, one use, an expiry. It was limited to one kind of request.
- **Reused:** those checks, the existing record of requests, the approval by phone, and the rule that ending a sharing needs no approval, which has just landed.
- **Not a repeat:** exactly 171 cases fail without the change.
- **Honest limits of that number:** 33 of them end because they call functions that are new here. Ten more stop where they read a card that the older code never sent, or use a part it does not have; they are no proof by themselves. One of the ten, "one card's button on another request's card is refused", shows the refusal only in the green run, because the older code has no such card. One older case, "a deferred card is built from the change, not the stored summary", fails there only because the older code closes a record that carries the new field; it is no proof either. Two new test files cannot load at all without the change and are not counted.

## Constitution check

One completed run on the record on 30 December 2026 at 21:45 Pacific, 113 standards, eleven possible points, all answered here:

- **What an answer proves is no longer said (Purpose, approval-account access):** it is said, once and plainly, where the owner decides about it: "Juno may be able to use this account too, so this is less secure than Face ID on your phone." Without that first yes no card appears. The record of the change now says so too.
- **At most three open requests (Judgment Within Floors):** not new; the limit was there before and is unchanged. A fourth request goes back to the agent, which is told why.
- **Values over 200 characters and values with parts (Judgment Within Floors):** kept for this change, and the papers say it plainly: a single mail or note over 200 characters cannot be approved once from a card; before, it could. A card that shows only a part would let the owner agree to words they did not see. The agent is told not to ask for a wider permission because of it. A card with the beginning, the length and a button to the whole text is a change of its own, S2665, planned for 10 January 2027.
- **Typing into a sign-in page (Boundaries Come From Governance):** changed: a sign-in still gets a card; what is typed is not shown, and the card names the site as the agent gives it.
- **A day of rest after "Not now" (Judgment Within Floors):** changed: where the card shows "Ask me again", the owner can take their "Not now" back with one tap on it, once and within a day. The rest only holds the agent, not the owner, and the agent names the time from which it may ask again.
- **"Tap again in a minute" (Ownership-Gated Side Effects):** as before for typed answers. Only the computer in charge may write an answer, and a tap that reaches another one changes nothing. Telegram delivers to the computer in charge; the sentence covers the moment of a change.
- **Slack keeps a typed answer (Channel Parity; The Owner Needs Only a Phone and a Face or Fingerprint):** right. The words are the same there from now on. The buttons for Slack are a change of their own, planned for 10 January 2027.
- **The agent's own words for an unknown tool (Agent Proposes, Operator Approves):** they never stand alone. Every value of the call stands below them, whole, and the sentence must name the target by its value. If one of them is missing, no card is sent.
- **No real card seen yet (Live-User-Channel Proof Before Done):** right, and nothing here says that it is done. To be looked at after the installation: the first real card and its tap in Telegram, before anybody is told that it works.
- **Rule 116. simplestRobustRoute:** one function for the words, and the existing record, checks and way of sending. Start: a request that needs a yes. End: one answer, the expiry or a withdrawal. Limit: three open requests, one use of each card.

## Second-pass review

**Reviewer:** Identity and Security Levels on 30 and 31 December 2026, another session of the same agent. It wrote none of the change, the cases or this record. Two more sessions read the words and the pictures: Project Alignment and Design Standards.

**Verdict:** PASS on the code, read, no test and no type check run by the readers

1. Identity read four versions. The button "Ask me again" came back once: the state of the request was not looked at again right before a new one was recorded, nor before a card was shown a second time. Both looks were added, with seven new cases, and Identity read that difference and passed it.
2. A fresh Approve is still needed after "Ask me again". The tap on that button approves nothing.
3. A step that only a phone with Face ID may approve gets no button in the chat, and nothing falls back to a code.
4. Project Alignment read every sentence a card can show, also the three kinds that have no "Ask me again", and the card for a sign-in.
5. Limits that stay, named by the reader: the agent supplies the name of the site on a sign-in card, and Instar cannot check it. A mail or note over 200 characters, or a call with nested values, goes back to the agent. S2665 is the follow-up for these.
6. The 32 drawings of the cards were drawn by the program itself from invented requests. They are not screens of Telegram.
7. Design Standards opened every drawing and found two cards that were not true. One said that somebody becomes an administrator in Slack, while the yes only changes whom the agent follows there. The other offered Approve for a request that the server always refused afterwards. The first now says what the yes changes, the second is no longer sent. Identity read this difference and passed it, and Project Alignment agreed to the new sentence. Design Standards then compared the 32 drawings of this version and their list with its own review and had no objection left.
8. All four pictures of the dashboard were **opened by the builder**, not by the readers. They show the permission page of an invented agent. Before, the heading holds a code and the text below names a tool and its raw fields. After, both are gone, and the page says in words what is asked, why, and which two buttons to look for in Telegram.
- Before: upgrades/side-effects/shots/an-approval-is-a-plain-sentence-and-two-buttons/before-allowed-390.png
- After: upgrades/side-effects/shots/an-approval-is-a-plain-sentence-and-two-buttons/after-allowed-390.png
- Before: upgrades/side-effects/shots/an-approval-is-a-plain-sentence-and-two-buttons/before-allowed-1280.png
- After: upgrades/side-effects/shots/an-approval-is-a-plain-sentence-and-two-buttons/after-allowed-1280.png
