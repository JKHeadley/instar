- **Harm:** A conversation loads every photo in full size, also when it is shown only as wide as a hand. A photo from a phone is several megabytes. On a slow connection a conversation with a few photos stays full of empty places for a long time, and the messages the reader wants to see wait behind them.
- **Smallest change:** The way a photo is loaded gets one more word: preview. With it the server sends a small copy, at most 800 pixels long. The computer makes it with the program macOS already has for this, once per photo, and keeps it as a cache. The web page asks for the small copy in the conversation, and for the photo itself on a tap.
- **Left out on purpose:** No outside service and no new package. Nothing is made before somebody looks at a photo. Moving pictures, videos and files come as before. A photo from Slack that another computer holds comes whole, as before. On Linux and Windows there is no such program, so the photo itself comes there. The iPhone and Mac apps ask for small copies with a version of their own.

# Side-Effects Review — Group: a conversation with photos opens fast

**Version / slug:** `group-a-chat-with-photos-opens-fast`

**Change class:** capability — ladder: not applicable: a faster way to show the same photos, with no decision that a model makes and no rollout switch, and a tap opens the photo itself as before

## Summary of the change

AppMediaPreviews makes small JPEG copies with the image program of macOS, one at a time and at low priority, in app-media/previews. The download route asks for one after all checks of the photo itself, and checks again after the wait. The web page shows the small copy and loads the photo itself on a tap, before the small ones that still wait.

## Composition

The single member is upgrades/side-effects/a-chat-with-photos-opens-fast.md, with its plain record upgrades/side-effects/a-chat-with-photos-opens-fast.eli16.md and its release fragment upgrades/next/a-chat-with-photos-opens-fast.md.

## Decision-point inventory

Can somebody get a small copy of a photo they may not see? No. The question for it stands behind every check of the photo itself, and the checks are made once more after the wait. Can it fill the disk? There are at most two thousand small copies, together about 150 megabytes, the oldest go first, and with a nearly full disk no new one is made. Why 800 pixels? On the web page a photo in a conversation is at most 360 points high, which is 720 pixels on a sharp screen; the photo itself is one tap away. Why one at a time? One takes about a tenth of a second, and the same computer also answers everybody else. What if two people ask at the same moment? They wait for the same copy. Can a removed photo live on as a small copy? No. It goes in the same step, and a copy that is just being made is not kept once the photo is gone.

## 1. Over-block

None. Nothing is refused that was not refused before.

## 2. Under-block

A photo on Linux and Windows still comes in full size, and so does one from Slack that another computer holds.

## 3. Level-of-abstraction fit

Simplest sound route: Beside the store that keeps the files, and in the one route that sends them.

## Framework generality

It holds for every session program alike: this is how a person looks at photos, no session takes part.

## 4. Signal and authority

None is added. A small copy follows the rights of its photo. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The removal of files takes the small copies along. Copies of files on other computers, the count of stored bytes and the backup of files know nothing of small copies, because each one can be made again.

## 6. External surfaces

GET /mobile/media with `preview=1` may answer with a JPEG and the header `X-Instar-Media-Variant: preview`, and `X-Instar-Media-Sha256` names the bytes that were sent. Without that header it is the photo itself, so an older server and an older page work with a newer one. A photo in a conversation on the web page can be tapped.

## 6b. Operator-surface quality

In a conversation each photo is a button now: a tap opens the picture itself in a sheet over the conversation, and the cross closes it. Nothing is sent and nothing is decided there. Agent proposes, operator approves: this change asks for no approval and touches none.

## 6c. Delight the user

A conversation with photos shows them almost at once, and a tap shows a photo in full.

1. Clear visual hierarchy: in the sheet stands the name of the photo, below it the photo and nothing else.
2. One obvious next action: tap the photo to see it, tap the cross to go back to the same place.
3. Calm spacing and type: the conversation looks exactly as before; the sheet is the one all pages use.
4. No internal ids or raw formatting: the sheet carries the name the photo was sent with.
5. On a phone the sheet fills the width, the cross is 44 pixels wide and high, and nothing runs over the edge.

The pictures show an invented conversation with a drawn picture.

The conversation itself, nothing tapped. Phone

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-1-chat-390.png

![Before: The conversation itself, nothing tapped. Phone](shots/a-chat-with-photos-opens-fast/before-1-chat-390.png)

- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-1-chat-390.png

![After: The conversation itself, nothing tapped. Phone](shots/a-chat-with-photos-opens-fast/after-1-chat-390.png)

The conversation itself, nothing tapped. Computer

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-1-chat-1280.png

![Before: The conversation itself, nothing tapped. Computer](shots/a-chat-with-photos-opens-fast/before-1-chat-1280.png)

- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-1-chat-1280.png

![After: The conversation itself, nothing tapped. Computer](shots/a-chat-with-photos-opens-fast/after-1-chat-1280.png)

A tap on a photo in a conversation. Phone

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-2-tapped-390.png

![Before: A tap on a photo in a conversation. Phone](shots/a-chat-with-photos-opens-fast/before-2-tapped-390.png)

- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-2-tapped-390.png

![After: A tap on a photo in a conversation. Phone](shots/a-chat-with-photos-opens-fast/after-2-tapped-390.png)

A tap on a photo in a conversation. Computer

- Before: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/before-2-tapped-1280.png

![Before: A tap on a photo in a conversation. Computer](shots/a-chat-with-photos-opens-fast/before-2-tapped-1280.png)

- After: upgrades/side-effects/shots/a-chat-with-photos-opens-fast/after-2-tapped-1280.png

![After: A tap on a photo in a conversation. Computer](shots/a-chat-with-photos-opens-fast/after-2-tapped-1280.png)

## 7. Multi-machine posture

Each computer makes and keeps its own small copies, and none is sent to another one. If a photo is not here yet, it is fetched from the other computer first, as today; the small copy is made after that.

## 8. Rollback cost

Reverting brings the photos back in full size. The folder with the small copies is removed with it, because a photo that is removed later would no longer take its small copy along. Nothing refers to it.

## Conclusion

A conversation with photos no longer loads megabytes to show a small picture. To be looked at after the installation, reading only: how many bytes a conversation with ten photos loads on the web page, before and after, and how long the first small copy takes. The aim is one twentieth of the bytes or less, and less than half a second.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats. A small copy is made only when somebody looks at the photo.

## Evidence pointers

tests/integration/mobile-native-media.test.ts, tests/e2e/mobile-native-media-alive.test.ts, tests/unit/console-chats-page.test.ts. To be looked at after the installation, reading only: how many bytes a conversation with ten photos loads on the web page, before and after, and how long the first small copy takes. The aim is one twentieth of the bytes or less, and less than half a second.

## Seen before

- **Searched:** the store and the routes for files of conversations, the web page for conversations, open and closed changes with the words preview, thumbnail and photo.
- **Found:** no earlier work on small copies.
- **Reused:** every check of the route that loads a photo, the store that keeps the files, and the sheet all pages use.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Judgment within floors: 800 pixels.** On the web page a photo in a conversation is at most 360 points high, which is 720 pixels on a sharp screen. The photo itself is one tap away.
- **Judgment within floors: two thousand copies.** Together they take about 150 megabytes, and a copy that went is made again in a tenth of a second. A second limit by size would guard against nothing more.
- **Judgment within floors: one at a time.** One copy takes about a tenth of a second, and the same computer answers everybody else at the same time. Whoever would wait longer than three seconds gets the photo itself.
- **No deferrals.** The gain was measured before the change lands: 7.1 megabytes became 70 kilobytes. The look after the installation only confirms it; it stands on the builder's list of looks with a day.
- **Coherence across stores.** Right: after a revert the small copy of a photo removed later would have stayed. The way back now includes the folder.

## Second-pass review

**Reviewer:** App Performance, a session that did not write the change, read the code and the tests on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 1583a9942110f407bb9f3833d918d6abc1863d9d.

1. A small copy is asked for only behind every check of the photo itself, and conversation, person, message and photo are asked once more after the wait. Checked.
2. First reading: a photo the program was too slow for stayed large until the next start of the server. It is tried again after a minute now. Checked.
3. First reading: with a hanging program every reader waited three seconds. Now one waits in vain at most, until a small copy was ready in time again. Checked.
4. First reading: a tapped photo waited behind all small ones. It goes first now. Checked.
5. With a nearly full disk no new small copy is made, and those that are there still come. Checked.
6. After the reading the change was carried onto the present base as 3b4ee207dbbcee96c5709020d60963e1e176a31f. Compared by program: its own lines are the same. The head 1654c086a572587d26ad72356da3376db0bf2686 adds one comment to that: it says at an error branch that the photo itself is sent then.

The pictures of the page were opened by the reviewer on 28 December 2026: before-1-chat-390.png, after-1-chat-390.png, before-1-chat-1280.png, after-1-chat-1280.png, and the pictures of the tap, before-2-tapped-390.png, after-2-tapped-390.png, before-2-tapped-1280.png, after-2-tapped-1280.png. With the small copy the conversation looks the same: the photo is sharp, in the same size and place, and nothing is cut off, moved or unclear.
