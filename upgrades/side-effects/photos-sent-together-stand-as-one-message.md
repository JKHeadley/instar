# Photos sent together in Telegram stand as one message: side effects

**Change class:** correction — corrects: observed: photos sent together stood as one message each in the web page and the Mac app — surface: a Telegram conversation as a paired device reads it

Tier 1. Runtime file: src/core/photoAlbums.ts, src/server/mobileConversationRoutes.ts, src/server/routes.ts, src/core/ConversationUnreadService.ts, dashboard/console/chats-model.js, dashboard/console/chats.js. Test file: tests/unit/conversation-read-markers.test.ts, tests/unit/console-chats-model.test.ts, tests/integration/telegram-platform-media.test.ts, tests/e2e/mobile-native-media-alive.test.ts.

- **Harm removed.** Photos sent together in Telegram appeared in the apps and the web page as one message per photo, each with the word "[photo]" above the picture. A thought sent as one thing looked like several.
- **Smallest change.** The rows are joined when they are read. Nothing is written, so old messages change too, and the installed apps need no new version. One small new file holds the rule; the message list and the unread count share it.
- **Left out on purpose.** What the session of the agent reads; the stored log; a photo sent alone, which keeps its word "[photo]" for now; photos of Slack, where one message already holds all its files; keeping the mark that Telegram itself gives such photos, which comes as a change of its own.
- **Over-block and under-block.** Over-block: none; no message is left out, and every picture stays in the answer. Under-block: several photos sent apart within one and the same second are joined, because the mark of Telegram is not kept yet.
- **Failure.** A row without a readable time, number or text is never joined. A picture that this machine does not hold keeps the word "[photo]" in the text.
- **Does the server wait?** None. The rows are in memory; ten more are read for a device.
- **Layer and authority.** None is added. The rows are joined after the check of what the reader may see, and only within one conversation. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine joins the messages in the answer it gives to a device, after the rows of all machines are together. Between machines the single rows travel as before, so an older machine needs nothing. A machine that does not hold one of the pictures says "[photo]" for that one.
- **External surfaces.** GET /telegram/topics/:topicId/messages, for a paired device only: one row for photos sent together, with "joinedMessageIds" naming the other numbers and the attachments counted from 0. The field is an addition. A read with the token of the agent gives the same single rows as before.
- **Rollback.** Revert the commit; the single messages come back at once. Nothing was written.
- LIVE: on with the installation, for old messages too

## Seen before

- **Searched:** both ways a conversation is read (one machine, all machines), scrolling back, the short refresh that sends only changed messages, the unread count and read marks, pins and links in the web page, and how the apps for iPhone and Mac page and draw such a message.
- **Found:** the web page takes fewer than 50 messages as the start of the conversation. So ten more are read for a device, and the page still holds as many messages as were asked for.
- **Found:** a read mark names one message. Without a change, the second photo would have stayed unread for another reader although its message was read. The group is counted as one and read as one, and the web page reports it again when a photo joins.
- **Found in review:** the log writes a photo as "[photo]" today and as a file path in older rows. The rule knows both, and the cases take their text from the program that writes the log.
- **Honest limits:** Telegram marks such photos, but the log does not keep that mark yet. Until then the rule is: same person, same second, consecutive message numbers, only photos or files, at most ten, at most one caption. Several photos sent apart within one and the same second are therefore joined too, and a group with two captions stays apart. When a page of 100, the most there is, is asked for, it can come back a few messages shorter, and a group at its oldest edge can be cut. An app that already showed the second photo alone keeps it until its next complete reading. Some old rows stand twice in a log; there a photo can still show beside its group.

## Constitution check

One completed run on the final record on 29 December 2026 at 08:19 Pacific, 113 standards, 5 possible points, all answered here:

- **Sender, second and number are signs and no proof of a group (Verify the State, Not Its Symbol):** true, and named as a limit. For messages already stored the mark of Telegram is gone, so these signs are all there is. A wrong join costs little: every picture and the one caption stay, only the message box is shared. Keeping the mark for new messages is entered as a change of its own.
- **The limits of one second, ten photos and one caption (Judgment Within Floors):** ten is the limit of Telegram itself, and it gives the photos of a group the same time. With two captions, joining would mix the words of two photos, so they stay apart. A model that judges each group would cost a call for every reading and could answer differently each time.
- **Ten extra messages may not be enough (Judgment Within Floors):** they need not be. When joining would leave fewer messages than were asked for while older ones exist, the oldest groups on the page stay apart. The page is then never short, and a case with four groups of six holds it.
- **The pictures show an invented conversation (Live-User-Channel Proof Before Done):** right, and the record says so. The case on a running test server sends two photos through the real Telegram handler to a paired phone. The look at the installed web page and at the Mac app is planned right after the installation, and nobody is told that it works before that look.
- **Work left for later without an entry (No Deferrals):** both parts are entered: the change that keeps the mark of Telegram, and the look after the installation, each with an owner and a date.

## Framework generality

No framework difference. Only the answer to a paired device changes; what a session of claude-code, codex-cli, gemini-cli or any other framework reads stays as it is.
