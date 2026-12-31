# Side-Effects Review — Group: Telegram albums stand together, a photo shows only its own words, one answer gets a no

**Version / slug:** `group-telegram-photos-and-answers-as-they-were-meant`

**Change class:** correction — corrects: observed: photos sent together in Telegram arrived with a mark that says they belong together, and the history dropped it, so an album whose photos fell into two seconds stood as single messages; a single photo or file from Telegram showed a word like [photo] before its text although the picture stood right below; a question sent with one named answer showed a single button and no way to tap no — surface: Telegram conversations in the app and on the web and Telegram conversations in the app and on the web and Telegram answer buttons

1. **Harm, one per member:** (1) Photos that somebody sends together in Telegram arrive one by one. Telegram gives each of them the same mark, but the history did not keep it. Until now the readers guessed: same sender, same second, numbers one behind the other, at most one caption. An album whose photos fall into two seconds, or that has two captions, stood apart in the app and on the web. Two albums in one second could be taken for one. (2) When somebody sends one photo in Telegram, the app and the web page show the word [photo] before the text, although the picture stands right below it. A file shows its name in brackets above its own tile. Photos sent together already come without that word. (3) When a session named only one answer to its question, the owner saw one button and could not tap a no. This was seen twice in a trial on 28 December 2026.
2. **Smallest change:** (1) The mark is kept as one more field on the row of a photo or file, on every way a message can take into the history, and the readers join rows with the same mark, the same sender and the same conversation. Rows without a mark are joined by the old rule. LIVE: on with the installation, for photos that arrive after it. (2) Where the rows of a Telegram conversation are prepared for a device, the leading word goes when the photo or file can be opened there. The joining of an album then takes the texts that are already prepared, so both follow one rule. LIVE: on with the installation. (3) The answers a sender names follow the rule that the text form already has: a yes gets a no beside it, any other single answer gets Not now. LIVE: on with the installation.
3. **Left out:** (1) What a session reads, the rows already written, videos, and the way messages are sent. (2) The history itself, what a session reads, voice notes, the preview line in the list of chats, and conversations from Slack. (3) An answer that contains a waiting or refusing word anywhere still stands alone. The list of these words is shared with the text form and stays as it is.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Photos of one album are known by the mark of Telegram | group-telegram-photos-and-answers-as-they-were-meant.md | upgrades/side-effects/telegram-photos-and-answers-as-they-were-meant.eli16.md |
| A photo sent alone shows no word before its text | group-telegram-photos-and-answers-as-they-were-meant.md | upgrades/side-effects/telegram-photos-and-answers-as-they-were-meant.eli16.md |
| One named answer gets a clear no beside it | group-telegram-photos-and-answers-as-they-were-meant.md | upgrades/side-effects/telegram-photos-and-answers-as-they-were-meant.eli16.md |

`mobileConversationRoutes.ts` is changed by S2384, which joins the photos of one album, and by S2426, which takes the leading word away. `routes.ts` takes the album mark of S2384 with a forwarded message and the second answer of S2307 in the reply route. `mobile-native-media-alive.test.ts` gets the album of S2384 and the single photo of S2426. `telegram-platform-media.test.ts` gets cases of S2384 and S2426. S2426 stands on S2384. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three are about what a person sees in a Telegram conversation, and the second stands on the first, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S2426 uses the joined rows of S2384, so an album and a single photo follow one rule; S2307 changes only what is sent.
- **Which setting removes it?** For the albums a revert does. For the single photo a revert does. For the buttons a revert does.

## Side-effects questions

1. **Over-block:** The albums refuse nothing. A mark that is not a short text of digits is left out, and the message itself is kept. The single photo refuses nothing; brackets that a person typed stay. The buttons refuse nothing.
2. **Under-block:** Videos in an album still stand apart or are missing, as before. If the photo or file cannot be opened there, the word stays, so that the reader knows what belongs there. A single answer that contains a waiting or refusing word keeps one button.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The mark is used only for showing. Who may read a conversation is not touched. A tap still counts as a typed answer and no more. See docs/signal-vs-authority.md.
5. **Interactions:** S2426 uses the joined rows of S2384, so an album and a single photo follow one rule; S2307 changes only what is sent. Photos already joined by the old rule keep their place. It stands on the change for albums and uses its joined rows, so both follow one rule. If a reply is cut off and the server is updated before the retry, the retry carries other buttons and is held; it cannot arrive twice. This was read, not tried.
6. **External surfaces:** Joined photos in the Telegram conversations of the app and of the web page, and the count of unread messages there; The words at a single photo or file in the Telegram conversations of the app and of the web page; A second button under a Telegram question that names one answer.
7. **Multi-machine posture:** The mark travels with the row in the copy that another computer keeps. A computer with an older version ignores it and joins by the old rule. The computer that answers prepares the row, and it takes the word away only when the file can be opened there. The computer that takes the reply adds the button; a computer that passes it on adds nothing.
8. **Rollback cost:** revert the commit, or one member's files. After a revert new rows carry no mark, and those that have one are read by the old rule. After a revert the word stands before the text again; nothing is stored. After a revert one named answer stands alone again; nothing is stored.

## Framework generality

The history is written before any agent program sees the message. The rows are prepared for a device the same way, whichever agent program answers. Every agent program sends its questions through the same reply route.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change and joined with the main line exactly seven of the 63 cases of the six test files fail. With it all 3457 cases of the 228 named files pass, taken over three runs on Linux and two Macs, none skipped.
- Without the change and joined with the main line exactly five of the 22 cases of the two test files fail. With it all 1043 cases of the 47 named files pass on Linux and a Mac, none skipped.
- Without the change and joined with the main line exactly ten of the 100 cases of the two test files fail. With it all 22192 cases of the 303 named files pass on Linux and a Mac; four more are switched off in the main line itself.

## 6b. Operator-surface quality

The page itself is not changed; it receives joined photos. The page itself is not changed; it receives a shorter text. No page for the buttons changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added by any of the three. The albums add no loop. The single photo adds no loop. The buttons add no loop.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The old rule guessed from sender, second and number; now the mark of Telegram decides where there is one. Albums came without the word already; a single photo now follows the same rule. The text form of a question had this rule already; named answers now follow it.

## Constitution check

Checked for each change by 30 December 2026 (one check for the albums; one check for the single photo; one check for the buttons), every run completed; every point is answered in the member's record: One completed check for the albums with two possible points, all answered in its record, One completed check for the single photo with one possible point, answered in its record, One completed check for the buttons with three possible points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Photos of one album are known by the mark of Telegram

- **Harm:** Photos that somebody sends together in Telegram arrive one by one. Telegram gives each of them the same mark, but the history did not keep it. Until now the readers guessed: same sender, same second, numbers one behind the other, at most one caption. An album whose photos fall into two seconds, or that has two captions, stood apart in the app and on the web. Two albums in one second could be taken for one.
- **Smallest change:** the mark is kept as one more field on the row of a photo or file, on every way a message can take into the history, and the readers join rows with the same mark, the same sender and the same conversation. Rows without a mark are joined by the old rule.
- **Left out on purpose:** what a session reads, the rows already written, videos, and the way messages are sent.

### Summary of the change

The mark is kept as text, because it can be longer than a safe number. telegramAlbum checks it at the entrances. photoAlbums joins marked rows by conversation, sender and mark, and unmarked rows as before. The count of unread messages takes an album as read only with its last photo.

### Decision-point inventory

Which rows belong to one album. Telegram decides it with its mark; for old rows the old rule stands.

### 1. Over-block

Nothing is refused. A mark that is not a short text of digits is left out, and the message itself is kept.

### 2. Under-block

Videos in an album still stand apart or are missing, as before.

### 3. Level-of-abstraction fit

Simplest sound route: at the entrance the mark is only kept; whoever shows the messages joins them. The rows themselves stay as they arrived.

### Framework generality

No framework difference. The history is written before any program sees the message.

### 4. Signal and authority

No new authority. The mark decides only how messages are shown, never who may do something. A message from the app never carries one. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added. Equal marks are compared.

### 5. Interactions

Lone photos and their words are the subject of a change that follows. Photos already joined by the old rule keep their place.

### 6. External surfaces

Joined photos in the Telegram conversations of the app and of the web page, and the count of unread messages there.

### 7. Multi-machine posture

The mark travels with the row in the copy that another computer keeps. A computer with an older version ignores it and joins by the old rule.

### 8. Rollback cost

Revert the commit. New rows then carry no mark; those that have one are read by the old rule.

### Conclusion

What Telegram says is kept, and nobody has to guess. To be looked at after the installation: with a throwaway agent, an invented album of three photos with two captions, once while the server runs and once while it restarts. It stands as one message with both captions.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One field for each photo. Nothing repeats.

### Evidence pointers

tests/unit/telegram-album-mark.test.ts, tests/unit/inbound-media-carriers.test.ts, tests/unit/conversation-read-markers.test.ts, tests/integration/telegram-forward-refused-inbound.test.ts, tests/integration/telegram-platform-media.test.ts, tests/e2e/mobile-native-media-alive.test.ts. To be looked at after the installation: with a throwaway agent, an invented album of three photos with two captions, once while the server runs and once while it restarts. It stands as one message with both captions.

### Seen before

- **Searched:** every way a photo or file takes into the history: received by the server itself, handed over by the receiving helper, kept in the queue while the server is away and played again, and copied to another computer.
- **Found:** each of these steps copies fields by name, so each had to learn the new one. The queue is the one that is forgotten most easily: it holds photos sent during a restart.
- **Used again:** the function that already joins photos for the app, the web and the count of unread messages.
- **Limit:** a chat can stay unread until the next message when another message stands between two photos of an album. It is never shown as read too early.
- **Limit:** videos in an album are not joined; the history does not hold them today either.
- **Limit:** albums from before the installation have no mark and are joined by the old rule.

### Constitution check

One completed run on the record on 29 December 2026 at 16:06 Pacific, 113 standards, 2 possible points, all answered here:

- **A mark may have 1 to 32 digits (Judgment Within Floors):** the limit only keeps foreign text of any length out of the history. It decides nothing about a person or a message. A 64-bit number has at most 20 digits, so 32 leaves room. If a longer mark ever came, the photo would be kept as before, without the mark, and would be joined by the old rule. That is what happens to every photo today.
- **A computer with an older version joins by the old rule (Cross-Machine Coherence Under Degraded Conditions):** right, and named openly in the record. It lasts only while the computers of one owner have different versions. Nothing is written differently and no message is lost: the older computer shows the photos as it does today, and after its update new photos stand together there too.

### Second-pass review

**Reviewer:** Claude Builder Four, a session that did not write the source, on 29 December 2026. The meaning was read by Telegram Parity on the same day.

**Verdict:** PASS on the code

1. Every way a photo or file takes into the history was followed line by line: received by the server, handed over by the helper, kept in the queue and played again, written to the shared log, and copied to another computer. The mark is kept on each.
2. The first version had one fault: the count of unread messages took an album that crosses seconds as read with its first photo. It now stands at its last photo, and a case holds that.
3. Telegram Parity asked that several captions do not run together. Each has its own line now.
4. The mark is checked as text of 1 to 32 digits at the entrances, and a message from the app never carries one.
5. The last change after the reading touched only invented message numbers in one test, so that all have the same length.
6. This is a reading of the code. The test runs are listed apart.

Tier 1. Runtime file: src/core/photoAlbums.ts, src/core/ConversationUnreadService.ts, src/core/leaderTail.ts, src/lifeline/MessageQueue.ts, src/lifeline/TelegramLifeline.ts, src/messaging/TelegramAdapter.ts, src/messaging/shared/MessageLogger.ts, src/server/mobileConversationRoutes.ts, src/server/routes.ts. Test file: tests/unit/telegram-album-mark.test.ts, tests/unit/inbound-media-carriers.test.ts, tests/unit/conversation-read-markers.test.ts, tests/integration/telegram-forward-refused-inbound.test.ts, tests/integration/telegram-platform-media.test.ts, tests/e2e/mobile-native-media-alive.test.ts.

- **Harm removed.** Photos that somebody sends together in Telegram arrive one by one. Telegram gives each of them the same mark, but the history did not keep it. Until now the readers guessed: same sender, same second, numbers one behind the other, at most one caption. An album whose photos fall into two seconds, or that has two captions, stood apart in the app and on the web. Two albums in one second could be taken for one.
- **Smallest change.** The mark is kept as one more field on the row of a photo or file, on every way a message can take into the history, and the readers join rows with the same mark, the same sender and the same conversation. Rows without a mark are joined by the old rule.
- **Left out on purpose.** What a session reads, the rows already written, videos, and the way messages are sent.
- **Over-block and under-block.** Two rows are joined by the mark although their captions differ. That is wanted: it is what the sender did.
- **Failure.** Without a mark, or with one that is not valid, the photo stands as a message of its own or is joined by the old rule. No message is lost for want of a mark.
- **Does the server wait?** Nobody waits. No further question is sent to Telegram.
- **Layer and authority.** No new authority. The mark decides only how messages are shown, never who may do something. A message from the app never carries one. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The mark travels with the row in the copy that another computer keeps. A computer with an older version ignores it and joins by the old rule.
- **External surfaces.** Joined photos in the Telegram conversations of the app and of the web page, and the count of unread messages there.
- **Rollback.** Revert the commit. New rows then carry no mark; those that have one are read by the old rule.
- LIVE: on with the installation, for photos and files that arrive from then on

### Seen before

- **Searched:** every way a photo or file takes into the history: received by the server itself, handed over by the receiving helper, kept in the queue while the server is away and played again, and copied to another computer.
- **Found:** each of these steps copies fields by name, so each had to learn the new one. The queue is the one that is forgotten most easily: it holds photos sent during a restart.
- **Used again:** the function that already joins photos for the app, the web and the count of unread messages.
- **Limit:** a chat can stay unread until the next message when another message stands between two photos of an album. It is never shown as read too early.
- **Limit:** videos in an album are not joined; the history does not hold them today either.
- **Limit:** albums from before the installation have no mark and are joined by the old rule.

### Constitution check

One completed run on the record on 29 December 2026 at 16:06 Pacific, 113 standards, 2 possible points, all answered here:

- **A mark may have 1 to 32 digits (Judgment Within Floors):** the limit only keeps foreign text of any length out of the history. It decides nothing about a person or a message. A 64-bit number has at most 20 digits, so 32 leaves room. If a longer mark ever came, the photo would be kept as before, without the mark, and would be joined by the old rule. That is what happens to every photo today.
- **A computer with an older version joins by the old rule (Cross-Machine Coherence Under Degraded Conditions):** right, and named openly in the record. It lasts only while the computers of one owner have different versions. Nothing is written differently and no message is lost: the older computer shows the photos as it does today, and after its update new photos stand together there too.

### Framework generality

No framework difference. The history is written before any program sees the message.

## Member: A photo sent alone shows no word before its text

- **Harm:** When somebody sends one photo in Telegram, the app and the web page show the word "[photo]" before the text, although the picture stands right below it. A file shows "[file: name]" above its own tile. Photos sent together already come without that word.
- **Smallest change:** where the rows of a Telegram conversation are prepared for a device, the leading word goes when the photo or file can be opened there. The joining of an album then takes the texts that are already prepared, so both follow one rule.
- **Left out on purpose:** the history itself, what a session reads, voice notes, the preview line in the list of chats, and conversations from Slack.

### Summary of the change

withTelegramMediaForDevice takes the leading word away when every file of the row is a photo or a file with a verified copy on this computer. Joined albums take the prepared texts.

### Decision-point inventory

Can the file be opened here, and is it a photo or a file: read from the record of the copy.

### 1. Over-block

Nothing is refused.

### 2. Under-block

The preview line in the list of chats still shows the word.

### 3. Level-of-abstraction fit

Simplest sound route: where the rows are prepared for a device. The history stays as it was written, because a session needs the word.

### Framework generality

No framework difference. The history is written before any program sees the message.

### 4. Signal and authority

No new authority. Only the text that is shown changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

It stands on the change that joins albums by the mark of Telegram and lands together with it. The way an album is joined stays the same.

### 6. External surfaces

The text above a photo or a file in the Telegram conversations of the app and of the web page.

### 7. Multi-machine posture

Each computer decides by its own copies. A computer without the copy keeps the word.

### 8. Rollback cost

Revert the commit. The word is shown again; nothing was written.

### Conclusion

Where the picture stands, no word has to say that it is one. To be looked at after the installation: an invented photo with a text and one without, sent to a throwaway agent. The app and the web page show the picture and only the words of the sender.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One read, one answer. Nothing repeats.

### Evidence pointers

tests/integration/telegram-platform-media.test.ts, tests/e2e/mobile-native-media-alive.test.ts. To be looked at after the installation: an invented photo with a text and one without, sent to a throwaway agent. The app and the web page show the picture and only the words of the sender.

### Seen before

- **Searched:** every place that puts such a word before a text or takes it away again.
- **Found:** the step that joins an album already takes the word away. A photo sent alone did not pass there.
- **Used again:** the same function that finds the caption behind the word.
- **Limit:** the preview line in the list of chats still shows the word. There no picture stands beside it.
- **Limit:** a photo whose copy is not on this computer keeps its word, because the reader would otherwise see an empty message.

### Constitution check

One completed run on the record on 29 December 2026 at 19:49 Pacific, 113 standards, 1 possible point, answered here:

- **A look on the real surface comes after the installation (Live-User-Channel Proof Before Done):** the PASS in the review is a PASS on the code and says so. What the change does is held before the landing by a test that takes a photo the way Telegram delivers it, through the real server, to a paired device, and reads the text the device gets. That a message with pictures and an empty text draws well was seen on both apps before. The look with an invented photo on a throwaway agent follows the installation, and until then nobody calls the change done for a person.

### Second-pass review

**Reviewer:** Codex Builder Two, a session that did not write the change, on 29 December 2026. The meaning was read by Telegram Parity on the same day.

**Verdict:** PASS on the code

1. The first version took the word away as soon as a file was recorded. A photo whose copy is missing would then have been an empty message. The word now goes only when every file of the row has a verified copy here.
2. A voice note keeps its text exactly, spaces included.
3. An album takes the texts that are already prepared, in the same order. The word stays for the one photo that is missing, and brackets typed by the sender stay.
4. Both heads hold the same tests; only the source line differs.
5. A message with a file and an empty text: photos without words were seen on the Mac and on the iPhone. A single file without words was read in the code of both apps and not seen on a screen: its name stands on the tile, and an empty text draws no line.
6. The reader ran no tests. The test runs are listed apart.

Tier 1. Runtime file: src/server/mobileConversationRoutes.ts. Test file: tests/integration/telegram-platform-media.test.ts, tests/e2e/mobile-native-media-alive.test.ts.

- **Harm removed.** When somebody sends one photo in Telegram, the app and the web page show the word "[photo]" before the text, although the picture stands right below it. A file shows "[file: name]" above its own tile. Photos sent together already come without that word.
- **Smallest change.** Where the rows of a Telegram conversation are prepared for a device, the leading word goes when the photo or file can be opened there. The joining of an album then takes the texts that are already prepared, so both follow one rule.
- **Left out on purpose.** The history itself, what a session reads, voice notes, the preview line in the list of chats, and conversations from Slack.
- **Over-block and under-block.** A text that begins with the very word the server puts there is cut only once, so the same word typed by a person after it stays.
- **Failure.** If the copy cannot be read or its kind is not known, the word stays as before.
- **Does the server wait?** Nobody waits. Nothing more is read than before.
- **Layer and authority.** No new authority. Only the text that is shown changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer decides by its own copies. A computer without the copy keeps the word.
- **External surfaces.** The text above a photo or a file in the Telegram conversations of the app and of the web page.
- **Rollback.** Revert the commit. The word is shown again; nothing was written.
- LIVE: on with the installation, also for photos that are already in the history

### Seen before

- **Searched:** every place that puts such a word before a text or takes it away again.
- **Found:** the step that joins an album already takes the word away. A photo sent alone did not pass there.
- **Used again:** the same function that finds the caption behind the word.
- **Limit:** the preview line in the list of chats still shows the word. There no picture stands beside it.
- **Limit:** a photo whose copy is not on this computer keeps its word, because the reader would otherwise see an empty message.

### Constitution check

One completed run on the record on 29 December 2026 at 19:49 Pacific, 113 standards, 1 possible point, answered here:

- **A look on the real surface comes after the installation (Live-User-Channel Proof Before Done):** the PASS in the review is a PASS on the code and says so. What the change does is held before the landing by a test that takes a photo the way Telegram delivers it, through the real server, to a paired device, and reads the text the device gets. That a message with pictures and an empty text draws well was seen on both apps before. The look with an invented photo on a throwaway agent follows the installation, and until then nobody calls the change done for a person.

### Framework generality

No framework difference. The history is written before any program sees the message.

## Member: One named answer gets a clear no beside it

- **Harm:** When a session named only one answer to its question, the owner saw one button, such as “Paid”, and could not tap a no. Seen twice in a trial on release 1.3.2955 on 28 December 2026.
- **Smallest change:** Give the answers a sender names the rule that the text form already has: a yes gets “no” beside it, any other single word gets “Not now”.
- **Left out on purpose:** An answer that contains a waiting or refusing word anywhere still stands alone. “Hold my seat” and “Paid, no receipt” therefore keep one button. The word list is shared with the text form and stays as it is.
If a reply is cut off, the server is updated before the retry, and the message has one named answer, the retry carries different buttons than the first try and is held. It cannot arrive twice. Read, not tried.

### Summary of the change

Offer a clear no beside a single named answer, at the place where the reply is sent.

### Decision-point inventory

The rule decides only which second button stands beside a single named answer.

### 1. Over-block

Nothing is blocked. A sender that wants exactly one button can no longer have it, unless that answer waits or refuses.

### 2. Under-block

A single answer with a waiting or refusing word anywhere in it still has no clear no beside it: “Paid, no receipt” and “Hold my seat” get one button.

### 3. Level-of-abstraction fit

Simplest sound route: The reply route is the only place that takes answers from a sender. Reading back sent buttons stays separate.

### Framework generality

The rule works on the text of an answer and does not depend on the agent framework.

### 4. Signal and authority

A tapped “no” or “Not now” reaches the conversation as typed text and has no other effect. Who may tap is unchanged. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The text form gives the same buttons as before. A typed “not now” now also closes such a question, because it is one of the offered answers.

### 6. External surfaces

The question in Telegram gets one more button. The reply script prints the buttons that were really sent, so the session sees both.

### 7. Multi-machine posture

The machine that receives the reply adds the second answer, and the finished pair travels to the machine that sends the message, which adds nothing to two answers. An older machine that passes on a single answer through the reply route gets the second one from a newer receiver. Through the sealed relay the sending machine decides, so an older sender still gives one button until it is updated.

### 8. Rollback cost

Revert the commit. Nothing is stored. An installed reply script keeps one help line until the next update.

### Conclusion

One rule serves both ways of naming an answer. To be looked at after the installation: repeat the two trial cases that showed one button, and confirm two buttons and one arriving answer in each.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds a button to a message that is sent anyway. It starts no action by itself.

### Evidence pointers

tests/unit/answer-buttons.test.ts, tests/e2e/answer-buttons-alive.test.ts. To be looked at after the installation: repeat the two trial cases that showed one button, and confirm two buttons and one arriving answer in each.

### Seen before

- **Searched:** Every reader of the named answers in src, and the open changes that touch the same files.
- **Who calls it:** The Telegram reply route, for what telegram-reply.sh sends with --answer.
- **Reused:** The existing rule of the text form, now in one function that both use.
- **Not used:** A change of the shared reader of named answers. It also reads buttons of messages already sent, and would report a button that does not exist.

### Constitution check

Checked once on 29 December 2026 against 113 standards. Three possible violations were named.

- **A word list decides (Rule 10).** True for its limit: “Hold my seat” and “Paid, no receipt” keep one button, as before. The list is the existing one of the text form. It can only leave out a helpful extra button. It never blocks a message, never changes what the owner says, and he can always write. A judgment by a model for each question would add waiting and cost to every such message. The gap stays and is named under “Left out”.
- **One affirmative button is no longer possible (Rule 57).** Intended. A single button gives the owner nothing to tap when the answer is not yet true. For a plain acknowledgment such as “Understood” the second button is not needed, but it does no harm: it means “not yet”, and the question can also be left open. A sender that wants other choices names two to four answers, and these stay exactly as named.
- **The look after the installation (Rule 71).** The correction itself is proven before landing: the new cases send the question through the real reply route, compare both buttons and tap the added one. The repeat of the two trial cases on the installed release is an additional look. It is tracked in the author's open commitment and has a date.

### Second-pass review

**Reviewer:** Claude Builder One, who did not write the change. Read on 29 December 2026.
**Verdict:** PASS on the code

By reading; the reader ran nothing. The text form gives the same buttons for every sentence as before. All five readers of buttons already sent go through the unchanged reading functions, so no button is reported that does not exist. An answer that is itself a no rightly stays alone, and the rule cannot make a double answer. The earlier checksum of the reply script is the right one, so an installed script is recognised and updated.

Two points were asked for and are in this paper: the words that still leave one button, and the retry across the update, which was read and not tried.

The change was then moved to a newer release. Its own lines are the same there, so the reading stands.

Tier 1. Runtime file: src/messaging/answerButtons.ts, src/server/routes.ts, src/core/PostUpdateMigrator.ts, src/templates/scripts/telegram-reply.sh. Test file: tests/unit/answer-buttons.test.ts, tests/e2e/answer-buttons-alive.test.ts.

- **Harm removed.** When a session named only one answer to its question, the owner saw one button, such as “Paid”, and could not tap a no. Seen twice in a trial on release 1.3.2955 on 28 December 2026.
- **Smallest change.** Give the answers a sender names the rule that the text form already has: a yes gets “no” beside it, any other single word gets “Not now”.
- **Left out on purpose.** An answer that contains a waiting or refusing word anywhere still stands alone. “Hold my seat” and “Paid, no receipt” therefore keep one button. The word list is shared with the text form and stays as it is.
If a reply is cut off, the server is updated before the retry, and the message has one named answer, the retry carries different buttons than the first try and is held. It cannot arrive twice. Read, not tried.
- **Over-block and under-block.** The rule adds a button for “Not now” also beside a refusal that the word list does not know, such as “Decline”. Both buttons then mean what they say. An answer with a waiting word anywhere in it keeps one button.
- **Failure.** Answers that do not fit on buttons still go out as text and never hold the message. For whoever installs: a reply held with the reason logical-send-content-conflict in the first minutes after the update is looked up at the server by its delivery id, not sent again. The first try may already have arrived.
- **Does the server wait?** No. The rule reads one short text.
- **Layer and authority.** A tapped “no” or “Not now” reaches the conversation as typed text and has no other effect. Who may tap is unchanged. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that receives the reply adds the second answer, and the finished pair travels to the machine that sends the message, which adds nothing to two answers. An older machine that passes on a single answer through the reply route gets the second one from a newer receiver. Through the sealed relay the sending machine decides, so an older sender still gives one button until it is updated.
- **External surfaces.** The question in Telegram gets one more button. The reply script prints the buttons that were really sent, so the session sees both.
- **Rollback.** Revert the commit. Nothing is stored. An installed reply script keeps one help line until the next update.
- LIVE: on with the installation

### Seen before

- **Searched:** Every reader of the named answers in src, and the open changes that touch the same files.
- **Who calls it:** The Telegram reply route, for what telegram-reply.sh sends with --answer.
- **Reused:** The existing rule of the text form, now in one function that both use.
- **Not used:** A change of the shared reader of named answers. It also reads buttons of messages already sent, and would report a button that does not exist.

### Constitution check

Checked once on 29 December 2026 against 113 standards. Three possible violations were named.

- **A word list decides (Rule 10).** True for its limit: “Hold my seat” and “Paid, no receipt” keep one button, as before. The list is the existing one of the text form. It can only leave out a helpful extra button. It never blocks a message, never changes what the owner says, and he can always write. A judgment by a model for each question would add waiting and cost to every such message. The gap stays and is named under “Left out”.
- **One affirmative button is no longer possible (Rule 57).** Intended. A single button gives the owner nothing to tap when the answer is not yet true. For a plain acknowledgment such as “Understood” the second button is not needed, but it does no harm: it means “not yet”, and the question can also be left open. A sender that wants other choices names two to four answers, and these stay exactly as named.
- **The look after the installation (Rule 71).** The correction itself is proven before landing: the new cases send the question through the real reply route, compare both buttons and tap the added one. The repeat of the two trial cases on the installed release is an additional look. It is tracked in the author's open commitment and has a date.

### Framework generality

The rule works on the text of an answer and does not depend on the agent framework.
