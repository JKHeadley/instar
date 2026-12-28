# Side-Effects Review — Group: one question in Telegram gives one answer

**Version / slug:** `group-one-question-one-answer`

**Change class:** correction — corrects: observed: on 28 December 2026 a test agent got a typed no and then a yes from a late tap on the same question, and after a typed answer the buttons stayed under it — surface: Telegram answer buttons

1. **Harm, one per member:** (1) A tap on a question failed, the owner typed “no”, and a later tap on the old “yes” gave the same session a second and opposite answer. The session could act on the wrong one. (2) A typed answer arrived, but the buttons stayed under the answered question, which looked open.
2. **Smallest change:** (1) One function reads what the owner wrote after the question. If it was one of the offered answers, a later tap changes nothing. If it was something else, the tap reaches the session together with those words, also when they were about something else. LIVE: on with the installation. (2) Two method names join the list of Telegram calls without message text in the check on outgoing calls. No other line of the check changes. LIVE: on with the installation.
3. **Left out:** (1) The buttons of a failed tap stay under the question for now; taking them away is a change of its own, still to come. A question is not marked as answered in a doubtful case. (2) The labels on buttons are not checked, as in every other call that carries them. A method the check does not know is still refused.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Once an answer was typed, an old button no longer sends a second one | group-one-question-one-answer.md | upgrades/side-effects/one-question-one-answer.eli16.md |
| The buttons under a question go away when the answer was typed | group-one-question-one-answer.md | upgrades/side-effects/one-question-one-answer.eli16.md |

Both members change tests/e2e/answer-buttons-alive.test.ts, each with cases of its own at different places. No runtime file is shared. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one stops a late tap from adding a second answer to a typed one, and one takes the buttons away after a typed answer, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the late tap a revert does. For the buttons a revert does.

## Side-effects questions

1. **Over-block:** With two open questions and a message in between, one typed word blocks late taps on both; the owner reads why and types the answer. A method on neither list is still refused, as before.
2. **Under-block:** Words that only another machine has seen are not known where the tap arrives. A quoted message over 200 characters loses its end; the full message reached the session before the tap. The case that compares the list with the code does not see a method name that a program puts together at run time.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** It only refuses a tap or sends it together with words of the same person; it never gives an answer. Who may tap and what a tap does are unchanged. See docs/signal-vs-authority.md.
5. **Interactions:** Both members change tests/e2e/answer-buttons-alive.test.ts, each with cases of its own at different places. The checks that act on a plain yes compare the whole message or its first word; the joint text starts with a bracket, so none of them takes it for a yes. The buttons on Work Board cards and pairing questions use the same call. The count of waiting messages becomes known; where a setting lets a standby machine take over an abandoned lead, that rule can now see it.
6. **External surfaces:** One new sentence in the existing small message after a tap; The existing Telegram conversation; no new message.
7. **Multi-machine posture:** The machine that receives the tap reads its own copy of the conversation, as before. Each machine applies the list of its own version; an older one leaves the buttons standing.
8. **Rollback cost:** revert the commit, or one member's files. A late tap after a failed one can add a second answer again. No format changes. The buttons stay after a typed answer again. No format changes.

## Framework generality

The rule sits in the server, before the text reaches a session, so it is the same for every engine. The check runs in the server and is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The late tap, on 28 December 2026: exactly the 15 planned cases fail without the change, and all pass with it.
- The buttons after a typed answer, on 28 December 2026: exactly the two planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes; the existing small message after a tap has one more sentence. The buttons under an answered question go away.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop, timer or new try. No loop, timer or new try.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A typed answer counted only when the question was the last message of the agent. The check did not know the call that takes the buttons away.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the late tap; one run for the buttons), every run completed; every point is answered in the member's record: One completed run for the late tap on 28 December 2026, six points, all answered in the record of the change, One completed run for the buttons on 28 December 2026, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A late tap no longer adds a second answer

- **Harm:** A tap on a question failed, the owner typed "no", and a later tap on the old "yes" gave the same session a second and opposite answer. Seen on a test agent on 28 December 2026.
- **Smallest change:** One function reads what the owner wrote after the question. If it was one of the offered answers, a later tap changes nothing. If it was something else, the tap reaches the session together with those words, also when they were about something else.
- **Left out on purpose:** The buttons of a failed tap stay under the question for now. Taking them away is a change of its own, still to come. A question is not marked as answered in a doubtful case.

### Summary of the change

`typedSince` in src/messaging/answerButtons.ts goes through the history of the conversation after the question. The tap handler in src/messaging/TelegramAdapter.ts asks it before a tap goes through and again before a late notice. `tapWithWords` writes the joint text.

### Decision-point inventory

Does a late tap still count? No, once an offered answer was typed after the question. Does it go alone? Not when the owner wrote other words after the question.

### 1. Over-block

With two open questions and a message in between, one typed word blocks late taps on both. The owner reads why and types the answer.

### 2. Under-block

Words that only another machine has seen are not known where the tap arrives. A quoted message over 200 characters loses its end; the full message reached the session before the tap.

### 3. Level-of-abstraction fit

The one tap handler, which taps from the lifeline and from our own polling both pass.

### Framework generality

The rule sits in the server, before the text reaches a session, so it holds for every agent framework.

### 4. Signal and authority

The tap handler already decides whether a tap counts. A tap has no more weight than a typed answer. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The comparison with the offered answers is word for word and only refuses a tap. What other words mean is left to the session, which is told to ask if in doubt.

### 5. Interactions

The checks that act on a plain yes compare the whole message or its first word. The joint text starts with a bracket, so none of them takes it for a yes. The text goes to the session. Two existing cases stated the old behaviour and were changed: a tap after a typed no that followed a newer question in words is refused, and a tap after an unrelated message arrives with that message.

### 6. External surfaces

One new sentence in the existing pop-up. No new message.

### 7. Multi-machine posture

The machine that receives the tap reads its own copy of the conversation, as before. Any machine that serves the session gets the finished text.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

One question gives the session one answer. To be looked at after the installation, for seven days: every tap that travelled with words, and whether the session asked or acted rightly.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

### Evidence pointers

tests/unit/answer-buttons.test.ts, tests/e2e/answer-buttons-alive.test.ts.

### Seen before

- **Searched:** a late tap after a typed answer that adds a second answer, and how typed answers close a question. The search covered chat, memory, handoffs, merged and open changes and the failure log.
- **Found:** a merged change of 28 December that confirms a tapped answer only after its delivery, and our own note about this fault.
- **Differs:** that change concerns what is shown after a tap. This concerns whether a tap still counts after words that came later than the question.

### Constitution check

The one run checked the change and raised six points.

- The rule compares words and does not judge the meaning, so one "no" can block taps on two questions. That is wanted. The comparison only refuses a tap, and the owner reads why and can type. It never gives an answer.
- A tap of the owner is refused although the typed word may have meant a question in words. That is true and stated above. The typed word itself reached the session, and typing stays open.
- The first offered answer counts, and only the last other message travels with the tap. A later change of mind that is typed reaches the session as an ordinary message. All other words reached the session as messages of their own before the tap.
- A quoted message over 200 characters loses its end, where a "do not" can stand. That is true and stays open here. The full message reached the session before the tap, the cut is marked with dots, and the text says not to act on the tap alone.
- Our advice and the words of the owner stand in one message. They are kept apart by the bracket, the quotation marks and the words "the same person wrote". The checks for a plain yes see only the message text, so the advice has to stand there.
- The quoted words carry a time but no message number, and double quotation marks inside them become single ones. The full message stands in the same conversation under that time.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change.

**Verdict:** CODE PASS on 28 December 2026 on head 0e4a25097204fe935a5e83183a648688c15ed648.

Runtime files: src/messaging/answerButtons.ts and src/messaging/TelegramAdapter.ts. Test files: tests/e2e/answer-buttons-alive.test.ts and tests/unit/answer-buttons.test.ts.

- **Harm removed.** One question gave the session two opposite answers. The session could act on the wrong one.
- **Smallest change.** One function, `typedSince`, reads what the owner wrote after the question. The tap handler asks it before a tap goes through, and again before it sends a late notice about a failed tap. Nothing new is stored.
- **An offered answer was typed.** The tap changes nothing, and the owner reads which answer already stands. The first one counts. The question is not marked as answered and keeps its buttons, because the answer may have meant another message.
- **Other words were typed.** The session gets one text with the tap, its time, the last other message (at most 200 characters) and the advice to go by what the person means.
- **An unrelated message travels with the tap too.** After a question, any plain message of the owner that is no offered answer is added to a later tap, also when it is about something else. The code does not judge the meaning. The session does, and may ask once more than needed.
- **What belongs to another question.** A reply under another question with buttons counts only there. So does a plain answer directly after a newer question that offers the same word. A reply under any other message counts for this question.
- **What never counts.** Messages from before the question, from another conversation, from another person or a team phone, passed on messages and commands.
- **Checks for a bare yes.** The words and the tap travel as one text that starts with a bracket. The checks that act on a plain yes compare the whole message or its first word, so they do not take this text for one. The text goes to the session.
- **Over-block and under-block.** With two open questions and a message in between, one typed word blocks late taps on both. The owner then types the answer. If the history no longer holds the question, message numbers decide what came later.
- **Existing cases changed.** Two cases stated the old behaviour. A tap after a typed no that followed a newer question in words is now refused. A tap after an unrelated message now arrives with that message.
- **Not part of this change.** The buttons of a failed tap stay under the question for now. Taking them away is a change of its own, still to come.
- **Layer and authority.** The tap handler already decides whether a tap counts. No new gate, and a tap still has no more weight than a typed answer. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that receives the tap reads its own copy of the conversation. Words that only another machine has seen are not known there, as before.
- **External surfaces.** One new sentence in the existing pop-up. No new message.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation, let a tap fail on a test agent, type an offered answer and tap the old button. Then do the same with other words. The cases replace the network and the session, so they do not show how a session acts on the combined text.

### UX Impact

What the user sees: after a typed answer a late tap says `so this tap changed nothing. You can still type.` and names the answer that already stands.

### Seen before

- **Searched:** a late tap after a typed answer that adds a second answer, and how typed answers close a question. The search covered chat, memory, handoffs, merged and open changes and the failure log.
- **Found:** a merged change of 28 December that confirms a tapped answer only after its delivery, and our own note about this fault.
- **Differs:** that change concerns what is shown after a tap. This concerns whether a tap still counts after words that came later than the question.

### Constitution check

The one run checked the change and raised six points.

- The rule compares words and does not judge the meaning, so one "no" can block taps on two questions. That is wanted. The comparison only refuses a tap, and the owner reads why and can type. It never gives an answer.
- A tap of the owner is refused although the typed word may have meant a question in words. That is true and stated above. The typed word itself reached the session, and typing stays open.
- The first offered answer counts, and only the last other message travels with the tap. A later change of mind that is typed reaches the session as an ordinary message. All other words reached the session as messages of their own before the tap.
- A quoted message over 200 characters loses its end, where a "do not" can stand. That is true and stays open here. The full message reached the session before the tap, the cut is marked with dots, and the text says not to act on the tap alone.
- Our advice and the words of the owner stand in one message. They are kept apart by the bracket, the quotation marks and the words "the same person wrote". The checks for a plain yes see only the message text, so the advice has to stand there.
- The quoted words carry a time but no message number, and double quotation marks inside them become single ones. The full message stands in the same conversation under that time.

### Framework generality

The rule sits in the server, before the text reaches a session, so it holds for every agent framework.

## Member: A typed answer takes the buttons away

- **Harm:** A typed answer arrived, but the buttons stayed under the answered question, which looked open. Seen on a test agent on 28 December 2026.
- **Smallest change:** Two method names join the list of Telegram calls without message text in the check on outgoing calls. No other line of the check changes.
- **Left out on purpose:** The labels on buttons are not checked, as in every other call that carries them. A method the check does not know is still refused.

### Summary of the change

`editMessageReplyMarkup` and `getWebhookInfo` stand on the list in src/messaging/invisible-payload.ts. The first changes only the buttons under a message, the second returns a status.

### Decision-point inventory

May this call leave? Yes for the two named methods. Every unknown method is still refused.

### 1. Over-block

None new. Two calls that were refused by mistake now go out.

### 2. Under-block

Button labels are text that people read, and this call does not check them. The call that sends a message treats them the same way.

### 3. Level-of-abstraction fit

The list belongs to the one check that every outgoing Telegram call passes.

### Framework generality

The rule sits in the server, so it holds for every agent framework.

### 4. Signal and authority

The check stays the only place that decides. Who may tap and what a tap does are unchanged. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Work Board cards, cards with a tapped answer and pairing questions use the same call, so their buttons are updated too. The count of waiting messages was unknown before; the rule that lets a standby machine take over an abandoned lead can now see it, where a setting turns that rule on.

### 6. External surfaces

Buttons go away in the existing conversation. No new message.

### 7. Multi-machine posture

Each machine applies its own version of the list. A machine on an older version leaves the buttons standing.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An answered question no longer looks open. To be looked at after the installation: type an offered answer to a test agent and see whether the buttons are gone.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

### Evidence pointers

tests/unit/telegram-egress-boundary.test.ts, tests/e2e/answer-buttons-alive.test.ts.

### Seen before

- **Searched:** buttons that stay after a typed answer, and methods the check on outgoing calls refuses. The search covered chat, memory, handoffs, merged and open changes and the failure log.
- **Found:** nothing about this fault. The nearest hits describe how answer buttons are written and what a person is told when a tap fails.
- **Differs:** those concern the question and the tap. This concerns our own refusal of the call that takes the buttons away.

### Constitution check

The one run checked the change and raised three points.

- Button labels can be visible text, so the name of the method alone does not prove that a call carries none. That is true. `sendMessage` carries the same labels unchecked, and this change keeps the two alike.
- The list case reads two files and skips calls that pass a name on. That limit is stated above. Such a call is still refused at run time and leaves a line in the log.
- The cases replace the network, so they do not prove that buttons disappear in Telegram. The look on a test agent after the installation is still owed.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change.

**Verdict:** CODE PASS on 28 December 2026 on head fdde1a1ea32be78768727e53df9227bbeb0cb577.

Runtime file: src/messaging/invisible-payload.ts. Test files: tests/e2e/answer-buttons-alive.test.ts and tests/unit/telegram-egress-boundary.test.ts.

- **Harm removed.** An answered question kept its buttons and looked open. The callers treat this step as tidying and swallow most of its errors, so the refusal showed only as a line in the log.
- **Smallest change.** Two names on the list of methods without message text. No other line of the check changes.
- **What each entry claims.** `editMessageReplyMarkup` takes the ids of a message and a keyboard. It cannot change the text. `getWebhookInfo` takes no parameters and returns a status.
- **Button labels.** People do read them. The check does not look at them in `sendMessage` either, so the new entry treats them the same way. Two callers send labels with this call, the others send an empty keyboard.
- **Over-block and under-block.** A method on neither list is still refused, and the existing case for that is unchanged. The new list case reads the source text of the adapter and the lifeline. It does not see a method name that a program puts together at run time.
- **What else starts to work.** The buttons on Work Board cards, on cards with a tapped answer and on pairing questions use the same call. The count of waiting messages was always unknown before. The rule that lets a standby machine take over an abandoned lead can now see it. That rule is off unless a setting turns it on, and where it is on, messages that nobody fetched for five minutes can now lead to a takeover as designed.
- **Failure.** If Telegram refuses the call, the buttons stay, as before. The answer itself does not depend on it.
- **Layer and authority.** The check stays the only place that decides. Who may tap and what a tap does are unchanged. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine applies its own version of the list. A machine on an older version leaves the buttons standing.
- **External surfaces.** The existing Telegram conversation. No new message.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation, type an offered answer to a test agent and look whether the buttons are gone. The cases replace the network, so they do not show how Telegram itself answers.

### UX Impact

What the user sees: after a typed answer the buttons under the question go away, because `editMessageReplyMarkup` is no longer refused.

### Seen before

- **Searched:** buttons that stay after a typed answer, and methods the check on outgoing calls refuses. The search covered chat, memory, handoffs, merged and open changes and the failure log.
- **Found:** nothing about this fault. The nearest hits describe how answer buttons are written and what a person is told when a tap fails.
- **Differs:** those concern the question and the tap. This concerns our own refusal of the call that takes the buttons away.

### Constitution check

The one run checked the change and raised three points.

- Button labels can be visible text, so the name of the method alone does not prove that a call carries none. That is true. `sendMessage` carries the same labels unchecked, and this change keeps the two alike.
- The list case reads two files and skips calls that pass a name on. That limit is stated above. Such a call is still refused at run time and leaves a line in the log.
- The cases replace the network, so they do not prove that buttons disappear in Telegram. The look on a test agent after the installation is still owed.

### Framework generality

The rule sits in the server, so it holds for every agent framework.
