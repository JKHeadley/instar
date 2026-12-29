- **Harm:** Photos sent together in Telegram appeared in the apps and the web page as one message per photo, each with the word "[photo]" above the picture. A thought sent as one thing looked like several.
- **Smallest change:** the rows are joined when they are read. Nothing is written, so old messages change too, and the installed apps need no new version. One small new file holds the rule; the message list and the unread count share it.
- **Left out on purpose:** what the session of the agent reads; the stored log; a photo sent alone, which keeps its word "[photo]" for now; photos of Slack, where one message already holds all its files; keeping the mark that Telegram itself gives such photos, which comes as a change of its own.

# Side-Effects Review — Group: photos sent together in Telegram stand as one message

**Version / slug:** `group-photos-sent-together-stand-as-one-message`

**Change class:** correction — corrects: observed: photos sent together stood as one message each in the web page and the Mac app — surface: a Telegram conversation as a paired device reads it

## Summary of the change

photoAlbums.ts says which rows belong together. withTelegramMediaForDevice makes one row of them: number, time and reply of the first, all attachments, the one caption. The route reads ten rows more for a device and gives back the number asked for. ConversationUnreadService.ts gives the group one position. In the web page a pin or a link to any of the photos finds the message, and a photo that was shown alone goes when its number is named.

## Composition

The single member is upgrades/side-effects/photos-sent-together-stand-as-one-message.md, with its plain record upgrades/side-effects/photos-sent-together-stand-as-one-message.eli16.md and its release fragment upgrades/next/photos-sent-together-stand-as-one-message.md.

## Decision-point inventory

One fixed rule over facts of the log: person, second, number, kind, caption. No text is interpreted and no model is asked.

## 1. Over-block

Nothing is refused. A group with two captions stays apart, so that no caption is lost.

## 2. Under-block

Photos sent apart within one second by the same person, with consecutive numbers and at most one caption, stand as one message. All pictures and the caption are there.

## 3. Level-of-abstraction fit

Simplest sound route: the answer for a device, where file paths are already replaced by pictures. The log and the session stay untouched.

## Framework generality

No framework difference. Only the answer to a paired device changes; what a session of claude-code, codex-cli, gemini-cli or any other framework reads stays as it is.

## 4. Signal and authority

None is added. The rows are joined after the check of what the reader may see, and only within one conversation. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment of a model is involved.

## 5. Interactions

The rows are joined after the rows of all machines are together and before the short refresh compares them, so a message that grows is sent again. The unread count uses the same rule, so the list and the conversation agree.

## 6. External surfaces

GET /telegram/topics/:topicId/messages, for a paired device only: one row for photos sent together, with "joinedMessageIds" naming the other numbers and the attachments counted from 0. The field is an addition. A read with the token of the agent gives the same single rows as before.

## 6b. Operator-surface quality

An open Telegram conversation shows photos sent together as one message: the caption, all pictures, one time. The word "[photo]" above them is gone. No button and no text is added.

## 6c. Delight the user

1. Clear visual hierarchy: the caption leads, the pictures follow.
2. One obvious next action: none is needed; the message has one menu instead of one per photo.
3. Calm spacing and type: the same message box as before, one instead of two.
4. No internal ids or raw formatting: the word "[photo]" goes.
5. Polish matched across surfaces: phone and computer show the same message.

The pictures show the real page files with an invented conversation in Chrome on 29 December 2026. They do not show a live dashboard or a physical phone. The line about a running session stands in all of them, because the invented server knows no sessions. The second photo runs on under the edge of the list, as in every long message, so the end of the message with its one time is not in the picture.

Two photos sent together. Phone

- Before: upgrades/side-effects/shots/photos-sent-together-stand-as-one-message/before-open-390.png

![Before: Two photos sent together. Phone](shots/photos-sent-together-stand-as-one-message/before-open-390.png)

- After: upgrades/side-effects/shots/photos-sent-together-stand-as-one-message/after-open-390.png

![After: Two photos sent together. Phone](shots/photos-sent-together-stand-as-one-message/after-open-390.png)

Two photos sent together. Computer

- Before: upgrades/side-effects/shots/photos-sent-together-stand-as-one-message/before-open-1280.png

![Before: Two photos sent together. Computer](shots/photos-sent-together-stand-as-one-message/before-open-1280.png)

- After: upgrades/side-effects/shots/photos-sent-together-stand-as-one-message/after-open-1280.png

![After: Two photos sent together. Computer](shots/photos-sent-together-stand-as-one-message/after-open-1280.png)

## 7. Multi-machine posture

Every machine joins the messages in the answer it gives to a device, after the rows of all machines are together. Between machines the single rows travel as before, so an older machine needs nothing. A machine that does not hold one of the pictures says "[photo]" for that one.

## 8. Rollback cost

Revert the commit; the single messages come back at once. Nothing was written.

## Conclusion

What was sent as one message is shown as one message. To be looked at after the installation: a conversation with photos sent together, on the web page and in the Mac app, shows one message with all pictures; the message before it can still be reached.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

## Evidence pointers

tests/unit/conversation-read-markers.test.ts, tests/unit/console-chats-model.test.ts, tests/integration/telegram-platform-media.test.ts, tests/e2e/mobile-native-media-alive.test.ts. To be looked at after the installation: a conversation with photos sent together, on the web page and in the Mac app, shows one message with all pictures; the message before it can still be reached.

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

## Second-pass review

**Reviewer:** Claude Builder Three, a session that did not write the change.

**Verdict:** PASS for the code of the final head, read as text, without a run of its own.

The first reading asked for one repair: when a second photo joins a message that was already read, the web page has to report the message again, or it stays unread for a reader who did not send it. That is in, with a case. The reviewer read the whole route of the conversation, the edge of a page, the joining of the rows of all machines and the rights: only photos of one sender in one conversation are joined, and every message that is no longer shown alone is named in the joined one.

A second session read the meaning and found that the first head knew only the older form of a photo in the log. The final head knows today's form too. It was run over a real log, reading only, and joined the groups that were known to belong together.

Limits the reviewer wants named: two files whose names hold a closing bracket stay apart, as today, and several photos sent apart within one and the same second are joined.

All four pictures were opened by the reviewer (upgrades/side-effects/shots/photos-sent-together-stand-as-one-message/before-open-390.png, upgrades/side-effects/shots/photos-sent-together-stand-as-one-message/after-open-390.png, upgrades/side-effects/shots/photos-sent-together-stand-as-one-message/before-open-1280.png, upgrades/side-effects/shots/photos-sent-together-stand-as-one-message/after-open-1280.png): before, two messages, each with the word "[photo]"; after, on the phone and on the computer, one message with the caption once and both photos in one frame.
