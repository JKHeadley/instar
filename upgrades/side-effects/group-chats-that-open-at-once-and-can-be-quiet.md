# Side-Effects Review — Group: one chat can be muted, a web chat opens at once, the newest message has a name

**Version / slug:** `group-chats-that-open-at-once-and-can-be-quiet`

**Change class:** capability — ladder: not applicable: one is a choice a person makes for one conversation and can take back, without it every notice comes as today, and the other two are repairs

1. **Harm, one per member:** (1) An app may ring when a Telegram chat has something new. The list told it that a chat is unread and how many messages, but not which message is the newest. A date changes also for other reasons, and a count can stay the same while a new message arrives. So the app could announce one message twice, or miss one. (2) Every reply in a conversation of the app sends a notice to the phone. A person who only wants to look at one conversation now and then could turn off the notices of the whole agent, and then also miss what waits for their answer. (3) On the web, a chat you open for the first time stays empty until every computer of the agent has answered, although the computer you are connected to has its messages at once. And a picture that loads later pushes the newest message out of view.
2. **Smallest change:** (1) One optional field on an unread row of the list, with the time and the number of the newest message. It is given only when the server holds that message in memory anyway. LIVE: on with the installation; an app uses it with one of its next versions. (2) The choice is saved in the record that already holds a pin of the same person for the same conversation, and travels to the other machines the way that record already does. LIVE: with the installation on the web page; the button in the apps comes with a later version of theirs. (3) The page also asks the connected computer alone and shows its messages while the others are still asked. The whole answer then joins them. A picture takes its whole height at once, and a reader at the end stays there. LIVE: on with the installation.
3. **Left out:** (1) What counts as unread, how something is marked as read, app chats and Slack, and the apps themselves. (2) Conversations of Telegram and Slack, which send their own notices; approvals and everything that waits for an answer; the unread count in the list; which messages arrive. An archive for conversations is not built here. (3) Slack chats, a chat opened by a link to one message, and a chat that is already shown from the copy saved in this browser open as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The list of chats names the newest unread message | group-chats-that-open-at-once-and-can-be-quiet.md | upgrades/side-effects/chats-that-open-at-once-and-can-be-quiet.eli16.md |
| One conversation of the app can be muted | group-chats-that-open-at-once-and-can-be-quiet.md | upgrades/side-effects/chats-that-open-at-once-and-can-be-quiet.eli16.md |
| A chat on the web opens at once | group-chats-that-open-at-once-and-can-be-quiet.md | upgrades/side-effects/chats-that-open-at-once-and-can-be-quiet.eli16.md |

`chats.js` gets the button of S2326 and the earlier first look of S2324. `ConversationUnreadService.ts` names the newest unread message for S2445 and when a question was asked for S2326. `mobileConversationRoutes.ts` carries the fields of S2445 and S2326. `conversation-list-pins.test.ts` gets cases of S2445 and S2326. `console-chats-page.test.ts` gets cases of S2326 and S2324. S2326 stands on S2445. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three are about reading messages in a conversation, and the second stands on the first, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S2326 uses the newest unread message that S2445 names; the page shows the button of S2326 also while S2324 is still asking the other computers.
- **Which setting removes it?** For the list a revert does. For muting the existing switch for pins turns it off, or a revert does. For the page a revert does.

## Side-effects questions

1. **Over-block:** The list refuses nothing; a wrongly formed value from another computer is left out and the row is kept. A conversation of Telegram or Slack cannot be muted here; the refusal says why. The page refuses nothing.
2. **Under-block:** When the newest message is not in memory, the field is missing and an app cannot tell new from old by it. A request without a question mark or words like please can stay quiet in a muted conversation; it stands there unread. When the connected computer holds none of the messages, the chat stays empty until the others have answered, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The field is given only to a reader who gets the row anyway. Each person mutes only for themselves, and approvals are never held back. The same reader asks for the same chat. See docs/signal-vs-authority.md.
5. **Interactions:** S2326 uses the newest unread message that S2445 names; the page shows the button of S2326 also while S2324 is still asking the other computers. The page that keeps folded rows in place reads the same rows; the field is taken out where unread marks are taken out. It stands on the change for the list and uses the newest unread message; a pin and a mute of the same conversation do not undo each other. Nothing counts as read before every computer has answered.
6. **External surfaces:** One more field in the answer that the apps and the web page read; A button and one line in an open conversation on the web page, and fewer notices for a muted conversation; The order in which the messages of a chat appear on the web page.
7. **Multi-machine posture:** A row from another computer keeps the field after a check of its form. A computer with an older version does not send it, and the row stays as today. The choice travels with the record of the pin to the other machines; a server that does not know it shows no button and sends every notice. The connected computer answers alone first, and the whole answer of all computers replaces nothing and joins.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the field disappears, and an app that reads it does as before. After a revert every notice comes again; the choice stays unread in the record. After a revert the page waits for every computer again; nothing is stored.

## Framework generality

The list reads stored messages, whichever program answers in a conversation. A notice is held back by the conversation, whichever agent program answers in it. The page shows stored messages, whichever agent program answers in a chat.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change and joined with the main line exactly four of the 48 cases of the four test files fail. With it all 1061 cases of the 46 named files pass on Linux, none skipped.
- Without the change and joined with the main line exactly eleven of the 330 cases of the ten test files fail. With it all 4886 cases of the 254 named files pass on Linux and a Mac; one case for Windows is switched off in the main line itself.
- Without the change and joined with the main line exactly seven of the 152 cases of the two test files fail. With it all 942 cases of the 25 named files pass on Linux, none skipped.

## 6b. Operator-surface quality

No page for the list changes. The bar of an open conversation has one new button, and the others stand behind three dots. The messages of a chat stand there earlier; their form is the same.

## 6c. Delight the user

A chat stands there at once, and one that is only for later can be quiet.

The pictures come from a real browser with invented content.

The bar of an open conversation, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/mute-a-conversation/before-open-390.png
- After: upgrades/side-effects/shots/mute-a-conversation/after-open-390.png
- After a tap on Mute: upgrades/side-effects/shots/mute-a-conversation/after-muted-390.png
- The other buttons, behind the three dots: upgrades/side-effects/shots/mute-a-conversation/after-more-390.png

- Before: upgrades/side-effects/shots/mute-a-conversation/before-open-1280.png
- After: upgrades/side-effects/shots/mute-a-conversation/after-open-1280.png
- After a tap on Mute: upgrades/side-effects/shots/mute-a-conversation/after-muted-1280.png

A chat opened for the first time while other computers are asked, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/web-chat-opens-at-once/before-390.png
- After: upgrades/side-effects/shots/web-chat-opens-at-once/after-390.png

- Before: upgrades/side-effects/shots/web-chat-opens-at-once/before-1280.png
- After: upgrades/side-effects/shots/web-chat-opens-at-once/after-1280.png

A picture that loads late, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/web-chat-opens-at-once/picture-before-390.png
- After: upgrades/side-effects/shots/web-chat-opens-at-once/picture-after-390.png

- Before: upgrades/side-effects/shots/web-chat-opens-at-once/picture-before-1280.png
- After: upgrades/side-effects/shots/web-chat-opens-at-once/picture-after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added by any of the three. The list adds no loop. Muting adds no loop. The page asks once more for each opened chat, the connected computer only; no loop.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The list had the count and the date; the message itself is new. A pin was the only choice for one conversation before; muting stands beside it. A chat saved in the browser opened at once before; now a chat that is not saved does too.

## Constitution check

Checked for each change by 30 December 2026 (one check for the list; one check for muting; one check for the page), every run completed; every point is answered in the member's record: One completed check for the list with one possible point, answered in its record, One completed check for muting with five possible points, all answered in its record, One completed check for the page with one remark, answered in its record: a real chat in the installed page is tried right after the installation.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/mute-a-conversation/before-open-390.png, upgrades/side-effects/shots/mute-a-conversation/after-open-390.png, upgrades/side-effects/shots/mute-a-conversation/after-muted-390.png, upgrades/side-effects/shots/mute-a-conversation/after-more-390.png, upgrades/side-effects/shots/mute-a-conversation/before-open-1280.png, upgrades/side-effects/shots/mute-a-conversation/after-open-1280.png, upgrades/side-effects/shots/mute-a-conversation/after-muted-1280.png, upgrades/side-effects/shots/web-chat-opens-at-once/before-390.png, upgrades/side-effects/shots/web-chat-opens-at-once/after-390.png, upgrades/side-effects/shots/web-chat-opens-at-once/picture-before-390.png, upgrades/side-effects/shots/web-chat-opens-at-once/picture-after-390.png, upgrades/side-effects/shots/web-chat-opens-at-once/before-1280.png, upgrades/side-effects/shots/web-chat-opens-at-once/after-1280.png, upgrades/side-effects/shots/web-chat-opens-at-once/picture-before-1280.png, upgrades/side-effects/shots/web-chat-opens-at-once/picture-after-1280.png. Before, three buttons fill the bar, and at 390 points the name Garden Plan is pushed out. Now the bar has "Mute" and three dots, and the name is readable. After a tap the button says "Unmute", and below stands "Muted. You still get a notice for a question, or when I write "please" or "I need your …".". The three dots open Attachments, Rename and Delete. The conversation is invented. Before, the opened chat shows only "Loading messages…". Now the messages stand there up to Apple count 14, with "Loading messages…" under them, at both widths. With a picture that loads late the newest message lay below the edge before; now Apple count 14 is in view. The chat is invented.

## Member: The list of chats names the newest unread message

- **Harm:** An app may ring when a Telegram chat has something new. The list told it that a chat is unread and how many messages, but not which message is the newest. A date changes also for other reasons, and a count can stay the same while a new message arrives. So the app could announce one message twice, or miss one.
- **Smallest change:** one optional field on an unread row of the list, "newestUnread", with the time and the number of the newest message. It is given only when the server holds that message in memory anyway.
- **Left out on purpose:** what counts as unread, how something is marked as read, app chats and Slack, and the apps themselves.

### Summary of the change

ConversationUnreadService gives the newest message with an unread Telegram row, from the marks it holds. The list route passes it on, checks it on rows from other computers, and compares it when a remembered row is marked as read: a message behind the mark keeps the row unread.

### Decision-point inventory

Whether a remembered row is still unread. Time and number of the newest message decide; if only the date is later, it stays unread too.

### 1. Over-block

Nothing is refused. A wrongly formed value from another computer is left out, and the row is kept.

### 2. Under-block

When the newest message is not in memory, the field is missing and an app cannot tell new from old by it.

### 3. Level-of-abstraction fit

Simplest sound route: the server knows the newest message, the app decides whether to ring.

### Framework generality

No framework difference. The list reads stored messages, whichever program answers in a conversation.

### 4. Signal and authority

No new authority. The field names a message in a chat that the reader may already read. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added. Two positions are compared.

### 5. Interactions

The page that keeps folded rows in place reads the same rows; the field is taken out where unread marks are taken out.

### 6. External surfaces

No visible surface yet: one more field in the answer that the apps and the web page read.

### 7. Multi-machine posture

A row from another computer keeps the field after a check of its form. A computer with an older version does not send it, and the row is as today. No computer is asked anything more.

### 8. Rollback cost

Revert the commit. The field disappears; an app that reads it does as before.

### Conclusion

A new message can be told from one that was announced already. To be looked at after the installation: with a throwaway agent and an invented Telegram chat, two messages one after the other; the row names the second, and after reading it the field is gone.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One value for each unread row. Nothing repeats and nothing is stored.

### Evidence pointers

tests/unit/conversation-unread-no-log-scan.test.ts, tests/integration/conversation-list-pins.test.ts, tests/integration/mobile-unread-messages.test.ts, tests/e2e/mobile-unread-messages-alive.test.ts. To be looked at after the installation: with a throwaway agent and an invented Telegram chat, two messages one after the other; the row names the second, and after reading it the field is gone.

### Seen before

- **Searched:** where the list decides that a chat is unread, the way a row takes from another computer, the page of rows remembered from another computer, and the marking of rows as read.
- **Found:** two messages can carry the same time. A remembered row whose newest message has the same time as the last one read must stay unread, and it does now.
- **Used again:** the marks that a change before this one keeps in memory, so no history file is read for this field.
- **Limit:** the field is missing when the newest message is not in memory, for example right after a start, and when the reader wrote it. An app then falls back on what it does today.
- **Limit:** the number of a message is only good for asking "is it the same?". It says nothing about order.
- **Limit:** the field comes for Telegram chats only.

### Constitution check

One completed run on the record on 29 December 2026 at 16:08 Pacific, 113 standards, 1 possible point, answered here:

- **The field can be missing (Never Silently Cut the Data a Decision Depends On):** a missing field is the sign itself. The specification says when it is absent: the newest message is not known without reading a file, or the reader wrote it. The mark that the chat is unread, which the reader needs, is always there and does not depend on the field. Only the question whether to ring a second time does, and there an app does what it does today. Reading a whole history file for every row, only to fill the field, would slow the list for everybody.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, on 29 December 2026. Apple App read the meaning of the field.

**Verdict:** PASS on the code

1. The field is given only on a row that is unread, only for a chat the reader may read, and never for a message the reader wrote.
2. A value from another computer is checked for its form and copied field by field.
3. A remembered row stays unread while its newest message lies behind the last one read, also when both have the same time. A row with only a later date stays unread too, and a case holds that.
4. The test files of the red head and of the change are equal.
5. This is a reading of the code. The test runs are listed apart.

Tier 1. Runtime file: src/core/ConversationUnreadService.ts, src/server/mobileConversationRoutes.ts, docs/specs/mobile-unread-messages.md, docs/specs/mobile-unread-messages.eli16.md. Test file: tests/unit/conversation-unread-no-log-scan.test.ts, tests/integration/conversation-list-pins.test.ts, tests/integration/mobile-unread-messages.test.ts, tests/e2e/mobile-unread-messages-alive.test.ts.

- **Harm removed.** An app may ring when a Telegram chat has something new. The list told it that a chat is unread and how many messages, but not which message is the newest. A date changes also for other reasons, and a count can stay the same while a new message arrives. So the app could announce one message twice, or miss one.
- **Smallest change.** One optional field on an unread row of the list, "newestUnread", with the time and the number of the newest message. It is given only when the server holds that message in memory anyway.
- **Left out on purpose.** What counts as unread, how something is marked as read, app chats and Slack, and the apps themselves.
- **Over-block and under-block.** The field comes on every unread Telegram row whose newest message is known, also when no app uses it. It is two short values.
- **Failure.** Without the field an app does what it does today. A row is never shown as read because the field is missing.
- **Does the server wait?** Nobody waits. No file is read and no computer is asked for it.
- **Layer and authority.** No new authority. The field names a message in a chat that the reader may already read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A row from another computer keeps the field after a check of its form. A computer with an older version does not send it, and the row is as today. No computer is asked anything more.
- **External surfaces.** No visible surface yet: one more field in the answer that the apps and the web page read.
- **Rollback.** Revert the commit. The field disappears; an app that reads it does as before.
- LIVE: on with the installation; an app uses the new field when its own next version reads it

### Seen before

- **Searched:** where the list decides that a chat is unread, the way a row takes from another computer, the page of rows remembered from another computer, and the marking of rows as read.
- **Found:** two messages can carry the same time. A remembered row whose newest message has the same time as the last one read must stay unread, and it does now.
- **Used again:** the marks that a change before this one keeps in memory, so no history file is read for this field.
- **Limit:** the field is missing when the newest message is not in memory, for example right after a start, and when the reader wrote it. An app then falls back on what it does today.
- **Limit:** the number of a message is only good for asking "is it the same?". It says nothing about order.
- **Limit:** the field comes for Telegram chats only.

### Constitution check

One completed run on the record on 29 December 2026 at 16:08 Pacific, 113 standards, 1 possible point, answered here:

- **The field can be missing (Never Silently Cut the Data a Decision Depends On):** a missing field is the sign itself. The specification says when it is absent: the newest message is not known without reading a file, or the reader wrote it. The mark that the chat is unread, which the reader needs, is always there and does not depend on the field. Only the question whether to ring a second time does, and there an app does what it does today. Reading a whole history file for every row, only to fill the field, would slow the list for everybody.

### Framework generality

No framework difference. The list reads stored messages, whichever program answers in a conversation.

## Member: One conversation of the app can be muted

- **Harm:** Every reply in a conversation of the app sends a notice to the phone. A person who only wants to look at one conversation now and then could turn off the notices of the whole agent, and then also miss what waits for their answer.
- **Smallest change:** the choice is saved in the record that already holds a pin of the same person for the same conversation, and travels to the other machines the way that record already does. No new store, no new address and no new setting.
- **Left out on purpose:** conversations of Telegram and Slack, which send their own notices; approvals and everything that waits for an answer; the unread count in the list; which messages arrive. Putting a conversation away into an archive is a piece of its own and is not built here.

### Summary of the change

ConversationListPins.ts: a mute is a row of its own beside the pin. AppConversationStore.ts says whether a stored reply asks nothing. MobilePush.ts leaves out a phone whose person muted the conversation, only for such a reply. ConversationUnreadService.ts leaves muted conversations out of the number on the icon and says for a row when its newest unread question was asked. The computer app raises its notices from the list and needs that, because a preview can be cut. In the web page the bar of an open conversation has "Mute"; where the bar is narrow, its other buttons open with one tap on the three dots, so that the title can be read. One more line for the server log, on the same list: when project conversations do not fit beside its first page, it says how many were left out, a number only, and only when that number changes.

### Decision-point inventory

One fixed rule: a question mark, "please", words like "I need your approval" or a quoted answer to give mean that the reply may ask something. When in doubt the notice comes. No model is asked, because the person chose the quiet themselves and the reply is still there to read.

### 1. Over-block

A reply that asks for something in words the rule does not know sends no notice in a muted conversation. It stands as unread in the list. What must not be missed goes as an approval or an item under Needs you, and those always notify.

### 2. Under-block

Whenever it is not certain that a reply asks nothing, the notice comes: text missing, an older machine, a line of the Work Board, a record that cannot be read.

### 3. Level-of-abstraction fit

Simplest sound route: the store of the pins and the sender of the notices, because the one already holds a choice per person and conversation, and the other already asks for each phone whether it may get the notice.

### Framework generality

No framework difference. The reply is judged where it is stored, the same for claude-code, codex-cli, gemini-cli and any other framework.

### 4. Signal and authority

None is added. A person can mute only what they may see, only for themselves. An agent that does it for a person has to name the person, as with a pin. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment of a model is involved.

### 5. Interactions

Notices of one conversation lie in one pile on the iPhone since an earlier change; a muted reply is left out before that. A pin set later keeps the mute, and a mute keeps the place of the pin.

### 6. External surfaces

POST /mobile/conversations/pins takes muted beside pinned, one per call. The first page of the list carries mutedRefs, and a muted row says asksAt, the time of its newest unread question, or null for none. POST /mobile/push/notify takes asksNothing. All of these are additions; older apps and machines send and read what they did.

### 6b. Operator-surface quality

An open conversation of the app has the button "Mute". After a tap it says "Unmute", and one line says what still comes. On a phone and beside the list, the bar had little room and cut the title to its first sign. There the buttons for attachments, renaming and deleting now open with one tap on the three dots, and the title can be read.

### 6c. Delight the user

1. Clear visual hierarchy: the title leads, the one new button stands beside it.
2. One obvious next action: "Mute" or "Unmute", never both.
3. Calm spacing and type: the same buttons and sizes as before, fewer at once.
4. No internal ids or raw formatting: none is shown.
5. Polish matched across surfaces: phone and computer show the same words in the same place.

The pictures show the real page files with an invented conversation in Chrome on 30 December 2026. They do not show a live dashboard or a physical phone. The line about a running session stands in all of them, because the invented server knows no sessions.

An open conversation. Phone

- Before: upgrades/side-effects/shots/mute-a-conversation/before-open-390.png

![Before: An open conversation. Phone](shots/mute-a-conversation/before-open-390.png)

- After: upgrades/side-effects/shots/mute-a-conversation/after-open-390.png

![After: An open conversation. Phone](shots/mute-a-conversation/after-open-390.png)

An open conversation. Computer

- Before: upgrades/side-effects/shots/mute-a-conversation/before-open-1280.png

![Before: An open conversation. Computer](shots/mute-a-conversation/before-open-1280.png)

- After: upgrades/side-effects/shots/mute-a-conversation/after-open-1280.png

![After: An open conversation. Computer](shots/mute-a-conversation/after-open-1280.png)

The conversation is muted. Phone

- Before: none — new screen: there was no such button.

- After: upgrades/side-effects/shots/mute-a-conversation/after-muted-390.png

![After: The conversation is muted. Phone](shots/mute-a-conversation/after-muted-390.png)

The conversation is muted. Computer

- Before: none — new screen: there was no such button.

- After: upgrades/side-effects/shots/mute-a-conversation/after-muted-1280.png

![After: The conversation is muted. Computer](shots/mute-a-conversation/after-muted-1280.png)

The other buttons after a tap on the three dots. Phone

- Before: none — new screen: there was no such button.

- After: upgrades/side-effects/shots/mute-a-conversation/after-more-390.png

![After: The other buttons after a tap on the three dots. Phone](shots/mute-a-conversation/after-more-390.png)

### 7. Multi-machine posture

The choice is copied to every machine of the agent with the record of the pin. It is a row of its own, so a pin and a mute made on two machines both stay. An older machine reads it as a repetition of the pin; it sends its notices as before. A reply from an older machine does not say that it asks nothing, so its notice comes.

### 8. Rollback cost

Revert the commit; the extra field in the records is then ignored and every notice comes again. Or set mobilePairing.native.listPins.enabled to false, which turns off pins and mutes together, without a restart.

### Conclusion

One conversation can be quiet while approvals and most questions still reach the person. To be looked at after the installation: a trial conversation on a throwaway agent is muted; a plain reply sends no notice, a reply with a question does, and the number on the icon does not grow.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. The choice stands until the person takes it back.

### Evidence pointers

tests/unit/conversation-list-pins.test.ts, tests/unit/conversation-read-markers.test.ts, tests/unit/mobile-push.test.ts, tests/unit/app-conversation-store.test.ts, tests/unit/console-chats-page.test.ts, tests/integration/conversation-list-pins.test.ts, tests/integration/mobile-push-routes.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/conversation-list-pins-alive.test.ts, tests/e2e/mobile-telegram-free-alive.test.ts. To be looked at after the installation: a trial conversation on a throwaway agent is muted; a plain reply sends no notice, a reply with a question does, and the number on the icon does not grow.

### Seen before

- **Searched:** every place that sends a notice to a phone, every reader of the record for pins, the number on the app icon in the server and in the apps, and how a reply on one machine reaches a phone that another machine serves.
- **Found:** another machine usually hears of a reply before it has its text. So the machine that stores the reply looks at the text and says with the notice that it asks nothing.
- **Found:** the number on the icon is written by the server with each reply and by the app itself. The server leaves muted conversations out from now on; the app does it with a later version, which is entered as an order with a date. Until then the app can count a muted conversation again when it is opened.
- **Found while testing:** the weekly reminder that there is no online backup asks without a question mark: it says what to answer. The rule now knows that form, and a case holds that this reminder still sends its notice.
- **Honest limits:** a request is seen by a question mark, by the word "please", by words like "I need your approval", or by saying how to answer, as in Answer "yes". One without any of them, or in another language without a question mark, stays quiet. For the time of the newest unread question, the list looks at the newest 100 messages, so an older one can lie outside of them; the notice to a phone does not depend on this, because each reply is looked at when it is stored. A machine with an older version reads a mute as a repetition of the pin as it was at that moment. When the mute itself or the text of a reply cannot be read, the notice comes. Only when it cannot be read whether the person may still see the conversation does that phone get no notice, as before this change.

### Constitution check

One completed run on the record on 30 December 2026 at 00:30 Pacific, 113 standards, 5 possible points, all answered here:

- **A fixed rule of words decides whether a muted reply sends its notice (Signal vs. Authority):** the person decides first. The rule decides nothing for the agent and holds back nothing the person did not mute. Nothing is held back in a conversation they did not mute themselves, and one tap takes the mute back. A plain mute would silence every reply there; the rule only lets more through: a question mark, "please", words like "I need your approval", or a sentence that says how to answer. The reply is stored and shown as unread in the list either way; only the number on the app icon leaves the muted conversation out. An approval and an item under Needs you never pass through this rule. What it cannot see is named as a limit.
- **The look at the newest 100 messages (Judgment Within Floors):** it only finds the time of the newest unread question for the list. It holds back no notice to a phone: each reply is looked at by itself when it is stored. A hundred messages is one page of the record, so that the list stays quick. The limit is named in the record.
- **An older machine reads a mute as the pin it stood on (Rule 31, Cross-Machine Coherence):** true, and named as a limit. It ends when that machine has this version. Until then the difference is a notice too many, never one too few.
- **The server and the app both write the number on the icon (Cross-Store Coherence):** true until the apps have their next version, and named in the record. Both are to follow one list, mutedRefs. The app's part is an entered order with a date to the session that builds the apps.
- **What happens when something cannot be read (Rule 95, Fail Direction):** each reader has its direction, and the record now says it more clearly. A mute that cannot be read mutes nothing, and a reply that cannot be read counts as one that may ask something: in both cases the notice comes. Only the older check whether the person may see the conversation at all sends nothing when it cannot answer, so that nobody hears of a conversation they may not see. This change does not touch that check.

### Second-pass review

**Reviewer:** Codex Builder One, a session that did not write the change.

**Verdict:** PASS for the code of the final head, read as text, without a run of its own.

The first reading asked for four changes: a failed look at a reply must not drop its notice; a message that could not be read must leave the question open; a pin on one machine and a mute on another must both stay; and the text must not promise more than the fixed rule can see. All four are in, each of the first three with a case. A later wide test run showed that the reminder about a missing online backup asks without a question mark; the rule was widened by that form, and the reviewer read and passed this difference too. The reviewer also confirmed that both heads hold the same tests and that the number on the icon still counts the triggering reply.

Limits the reviewer wants named: the list looks at the newest 100 messages only, the rule cannot recognize every request, and a phone gets no notice when its access cannot be checked.

The mute flow was **opened by the reviewer** at 390px and 1280px. The reviewer verified the title, Mute/Unmute state, overflow actions, and the muted notice guidance. Opened on 30 December 2026 by Codex Builder One: before-open-390.png, before-open-1280.png, after-open-390.png, after-open-1280.png, after-muted-390.png, after-muted-1280.png, after-more-390.png. At 1280 by 728 the end of the muted notice line lies under the visible part of the page and is reached by scrolling.

Tier 1. Runtime file: src/core/ConversationListPins.ts, src/core/MobilePush.ts, src/core/AppConversationStore.ts, src/core/AppConversationService.ts, src/core/ConversationUnreadService.ts, src/server/AgentServer.ts, src/server/mobileConversationRoutes.ts, src/server/mobilePairingRoutes.ts, dashboard/console/chats.js, dashboard/console/chats-model.js, dashboard/console/console.css. Test file: tests/unit/conversation-list-pins.test.ts, tests/unit/conversation-read-markers.test.ts, tests/unit/mobile-push.test.ts, tests/unit/app-conversation-store.test.ts, tests/unit/console-chats-page.test.ts, tests/integration/conversation-list-pins.test.ts, tests/integration/mobile-push-routes.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/conversation-list-pins-alive.test.ts, tests/e2e/mobile-telegram-free-alive.test.ts.

- **Harm removed.** Every reply in a conversation of the app sends a notice to the phone. A person who only wants to look at one conversation now and then could turn off the notices of the whole agent, and then also miss what waits for their answer.
- **Smallest change.** The choice is saved in the record that already holds a pin of the same person for the same conversation, and travels to the other machines the way that record already does. No new store, no new address and no new setting.
- **Left out on purpose.** Conversations of Telegram and Slack, which send their own notices; approvals and everything that waits for an answer; the unread count in the list; which messages arrive. Putting a conversation away into an archive is a piece of its own and is not built here.
- **Over-block and under-block.** Over-block: a reply that needs the person but has no question mark, no words for a request and does not say how to answer stays quiet in a muted conversation; it stands there as unread. Under-block: such a sentence that is not meant for the person still sends a notice.
- **Failure.** A choice that cannot be read mutes nothing. If the choice cannot be saved, the page says so and the button keeps its old word.
- **Does the server wait?** None. The check looks into records that are already in memory.
- **Layer and authority.** None is added. A person can mute only what they may see, only for themselves. An agent that does it for a person has to name the person, as with a pin. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The choice is copied to every machine of the agent with the record of the pin. It is a row of its own, so a pin and a mute made on two machines both stay. An older machine reads it as a repetition of the pin; it sends its notices as before. A reply from an older machine does not say that it asks nothing, so its notice comes.
- **External surfaces.** POST /mobile/conversations/pins takes muted beside pinned, one per call. The first page of the list carries mutedRefs, and a muted row says asksAt, the time of its newest unread question, or null for none. POST /mobile/push/notify takes asksNothing. All of these are additions; older apps and machines send and read what they did.
- **Rollback.** Revert the commit; the extra field in the records is then ignored and every notice comes again. Or set mobilePairing.native.listPins.enabled to false, which turns off pins and mutes together, without a restart.
- LIVE: on with the installation; the button in the apps comes with a later version of theirs

### Seen before

- **Searched:** every place that sends a notice to a phone, every reader of the record for pins, the number on the app icon in the server and in the apps, and how a reply on one machine reaches a phone that another machine serves.
- **Found:** another machine usually hears of a reply before it has its text. So the machine that stores the reply looks at the text and says with the notice that it asks nothing.
- **Found:** the number on the icon is written by the server with each reply and by the app itself. The server leaves muted conversations out from now on; the app does it with a later version, which is entered as an order with a date. Until then the app can count a muted conversation again when it is opened.
- **Found while testing:** the weekly reminder that there is no online backup asks without a question mark: it says what to answer. The rule now knows that form, and a case holds that this reminder still sends its notice.
- **Honest limits:** a request is seen by a question mark, by the word "please", by words like "I need your approval", or by saying how to answer, as in Answer "yes". One without any of them, or in another language without a question mark, stays quiet. For the time of the newest unread question, the list looks at the newest 100 messages, so an older one can lie outside of them; the notice to a phone does not depend on this, because each reply is looked at when it is stored. A machine with an older version reads a mute as a repetition of the pin as it was at that moment. When the mute itself or the text of a reply cannot be read, the notice comes. Only when it cannot be read whether the person may still see the conversation does that phone get no notice, as before this change.

### Constitution check

One completed run on the record on 30 December 2026 at 00:30 Pacific, 113 standards, 5 possible points, all answered here:

- **A fixed rule of words decides whether a muted reply sends its notice (Signal vs. Authority):** the person decides first. The rule decides nothing for the agent and holds back nothing the person did not mute. Nothing is held back in a conversation they did not mute themselves, and one tap takes the mute back. A plain mute would silence every reply there; the rule only lets more through: a question mark, "please", words like "I need your approval", or a sentence that says how to answer. The reply is stored and shown as unread in the list either way; only the number on the app icon leaves the muted conversation out. An approval and an item under Needs you never pass through this rule. What it cannot see is named as a limit.
- **The look at the newest 100 messages (Judgment Within Floors):** it only finds the time of the newest unread question for the list. It holds back no notice to a phone: each reply is looked at by itself when it is stored. A hundred messages is one page of the record, so that the list stays quick. The limit is named in the record.
- **An older machine reads a mute as the pin it stood on (Rule 31, Cross-Machine Coherence):** true, and named as a limit. It ends when that machine has this version. Until then the difference is a notice too many, never one too few.
- **The server and the app both write the number on the icon (Cross-Store Coherence):** true until the apps have their next version, and named in the record. Both are to follow one list, mutedRefs. The app's part is an entered order with a date to the session that builds the apps.
- **What happens when something cannot be read (Rule 95, Fail Direction):** each reader has its direction, and the record now says it more clearly. A mute that cannot be read mutes nothing, and a reply that cannot be read counts as one that may ask something: in both cases the notice comes. Only the older check whether the person may see the conversation at all sends nothing when it cannot answer, so that nobody hears of a conversation they may not see. This change does not touch that check.

### Framework generality

No framework difference. The reply is judged where it is stored, the same for claude-code, codex-cli, gemini-cli and any other framework.

## Member: A chat on the web opens at once

- **Harm:** On the web, a chat you open for the first time stays empty until every computer of the agent has answered, although the computer you are connected to has its messages at once. And a picture that loads later pushes the newest message out of view.
- **Smallest change:** The page also asks the connected computer alone and shows its messages while the others are still asked. The whole answer then joins them. A picture takes its whole height at once, and a reader at the end stays there.
- **Left out on purpose:** Slack chats, a chat opened by a link to one message, and a chat that is already shown from the copy saved in this browser open as before.

### Summary of the change

The page also asks the connected computer alone and shows its messages while the others are still asked. The whole answer then joins them. A picture takes its whole height at once, and a reader at the end stays there.

### Decision-point inventory

Slack chats, a chat opened by a link to one message, and a chat that is already shown from the copy saved in this browser open as before.

### 1. Over-block

None: nothing is refused.

### 2. Under-block

If the connected computer has none of the messages, the chat stays empty until the others answer.

### 3. Level-of-abstraction fit

Simplest sound route: At the opening of a chat in the page, where the answers are put together.

### Framework generality

Who sees it: a person who opens a chat on the web, on a phone or a computer, that this browser has not saved.

### 4. Signal and authority

The same people see the same chats. The first request has the same signature and the same access check as the second; if it is refused, nothing is shown. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. The page shows what the computer returned.

### 5. Interactions

The opening at the first unread message, the New messages button and the copy saved in the browser use only the answer of all computers. A message that arrives live during the opening is saved together with that answer.

### 6. External surfaces

Who sees it: a person who opens a chat on the web, on a phone or a computer, that this browser has not saved.

### 6b. Operator-surface quality

Opening a chat asks for nothing and changes no permission. The line "Loading messages…" says that more messages can still come.

### 6c. Delight the user

A chat opens with its messages instead of an empty box. The pictures use invented messages. In the first two pairs the other computers have not answered yet; in the last two everything has been loaded.

- Before: upgrades/side-effects/shots/web-chat-opens-at-once/before-390.png

![Phone, other computers still asked, before](shots/web-chat-opens-at-once/before-390.png)

- After: upgrades/side-effects/shots/web-chat-opens-at-once/after-390.png

![Phone, other computers still asked, after](shots/web-chat-opens-at-once/after-390.png)

- Before: upgrades/side-effects/shots/web-chat-opens-at-once/before-1280.png

![Computer, other computers still asked, before](shots/web-chat-opens-at-once/before-1280.png)

- After: upgrades/side-effects/shots/web-chat-opens-at-once/after-1280.png

![Computer, other computers still asked, after](shots/web-chat-opens-at-once/after-1280.png)

- Before: upgrades/side-effects/shots/web-chat-opens-at-once/picture-before-390.png

![Phone, after a picture has loaded, before](shots/web-chat-opens-at-once/picture-before-390.png)

- After: upgrades/side-effects/shots/web-chat-opens-at-once/picture-after-390.png

![Phone, after a picture has loaded, after](shots/web-chat-opens-at-once/picture-after-390.png)

- Before: upgrades/side-effects/shots/web-chat-opens-at-once/picture-before-1280.png

![Computer, after a picture has loaded, before](shots/web-chat-opens-at-once/picture-before-1280.png)

- After: upgrades/side-effects/shots/web-chat-opens-at-once/picture-after-1280.png

![Computer, after a picture has loaded, after](shots/web-chat-opens-at-once/picture-after-1280.png)

### 7. Multi-machine posture

The page asks the connected computer and all computers side by side. The first answer only fills the screen: it draws no unread line, offers no earlier page, is not saved and reports nothing as read. The answer of all computers does these things as before.

### 8. Rollback cost

Revert the commit and reload the page. No stored format changes.

### Conclusion

One place in the page changes, and the messages shown early count as read only with the whole answer. In Chromium with an invented chat, from the click to the first message: with the other computers at 1.5 seconds, 1,508 to 1,533 milliseconds before and 28 to 88 after; with them at 150 milliseconds, 157 to 179 before and 27 to 66 after. A picture that loaded later left 323 pixels missing to the end before and 0 after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Slack chats, a chat opened by a link to one message, and a chat that is already shown from the copy saved in this browser open as before.

### Evidence pointers

tests/unit/console-chats-page.test.ts, tests/unit/console-chats-visible-read.test.ts. In Chromium with an invented chat, from the click to the first message: with the other computers at 1.5 seconds, 1,508 to 1,533 milliseconds before and 28 to 88 after; with them at 150 milliseconds, 157 to 179 before and 27 to 66 after. A picture that loaded later left 323 pixels missing to the end before and 0 after.

### Seen before

On the web, a chat you open for the first time stays empty until every computer of the agent has answered, although the computer you are connected to has its messages at once. And a picture that loads later pushes the newest message out of view.

### Constitution check

The check completed on 30 December 2026 at 02:27 Pacific. One run checked 113 standards and made one remark. The program was not changed because of it.

(1) **Live proof before done.** The trials used a real browser with an invented chat, not a real conversation. ANSWER: that is right, and this paper calls the change ready, not done. The page is served by the installed program, so a real conversation can show it only after the installation. Then the author opens a chat for the first time in the installed page, with more than one computer connected, and writes down how long the first message takes, that the others join it in order, and that nothing counts as read before. Until this is written down nobody is told that it works. If it does not hold, the commit is reverted; nothing stored has to be changed back.

### Second-pass review

**Reviewer:** Claude Builder Two (non-author) read the code and opened the pictures.

**Verdict:** PASS on the code of the final revision and on all eight pictures.

On 30 December 2026 the reviewer read the first revision and found one fault: in a chat with an “Earlier messages” button, a reader was not kept at the end when the answer of all computers arrived, and a chat with unread messages did not go to the first unread one. The button takes height from the list, and the page asked too late whether the reader was at the end. The second revision asks before the button shows. A new case fails without this. The reviewer’s own browser trial, with 40 and 60 invented messages, read and unread, at 390 and 1280 pixels, was repeated on the second revision, by the author and by the reviewer: all eight cases end as before the change.

All eight pictures were opened by the reviewer on 30 December 2026 at 02:24 Pacific: before-390.png, after-390.png, before-1280.png, after-1280.png, picture-before-390.png, picture-after-390.png, picture-before-1280.png and picture-after-1280.png. PASS. Before, the chat is empty with “Loading messages…”; after, the messages stand there with that line under them. Before, a loaded picture pushes the newest message out of view; after, it stands at the end. The pictures were taken on the first revision; the lines changed since then do not touch what they show.

The third revision changes only a test helper: an older case counted one read at the opening, where there are now two. The reviewer read these lines and passed them; the page is the one passed before.

Both edited test files ran three times in a row on the Mac mini, 152 of 152 cases each time, and once on Linux.

Tier 1. Runtime file: The conversation view of the dashboard and two of its test files change. The server and its access rules stay the same.. Test file: tests/unit/console-chats-page.test.ts, tests/unit/console-chats-visible-read.test.ts.

- **Harm removed.** On the web, a chat you open for the first time stays empty until every computer of the agent has answered, although the computer you are connected to has its messages at once. And a picture that loads later pushes the newest message out of view.
- **Smallest change.** The page also asks the connected computer alone and shows its messages while the others are still asked. The whole answer then joins them. A picture takes its whole height at once, and a reader at the end stays there.
- **Left out on purpose.** Slack chats, a chat opened by a link to one message, and a chat that is already shown from the copy saved in this browser open as before.
- **Over-block and under-block.** Messages of the connected computer that are older than the first page of all computers stand there without the others' messages of that time until earlier messages are loaded. A chat with unread messages first shows its end and moves to the first unread message when all computers have answered, unless the reader has scrolled. One more small request is sent for each such opening.
- **Failure.** If the connected computer refuses, fails or has no message, the page waits for all computers as before. If all computers together cannot be read, the messages stay, the page says so, and the next complete answer fills the gaps.
- **Does the server wait?** The opening waits for less than before. No new clock runs.
- **Layer and authority.** The same people see the same chats. The first request has the same signature and the same access check as the second; if it is refused, nothing is shown. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page asks the connected computer and all computers side by side. The first answer only fills the screen: it draws no unread line, offers no earlier page, is not saved and reports nothing as read. The answer of all computers does these things as before.
- **External surfaces.** Who sees it: a person who opens a chat on the web, on a phone or a computer, that this browser has not saved.
- **Rollback.** Revert the commit and reload the page. No stored format changes.
- LIVE: on with the installation

### Seen before

On the web, a chat you open for the first time stays empty until every computer of the agent has answered, although the computer you are connected to has its messages at once. And a picture that loads later pushes the newest message out of view.

### Constitution check

The check completed on 30 December 2026 at 02:27 Pacific. One run checked 113 standards and made one remark. The program was not changed because of it.

(1) **Live proof before done.** The trials used a real browser with an invented chat, not a real conversation. ANSWER: that is right, and this paper calls the change ready, not done. The page is served by the installed program, so a real conversation can show it only after the installation. Then the author opens a chat for the first time in the installed page, with more than one computer connected, and writes down how long the first message takes, that the others join it in order, and that nothing counts as read before. Until this is written down nobody is told that it works. If it does not hold, the commit is reverted; nothing stored has to be changed back.

### Framework generality

Who sees it: a person who opens a chat on the web, on a phone or a computer, that this browser has not saved.
