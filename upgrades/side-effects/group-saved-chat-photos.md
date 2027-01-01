- **Harm:** On the web, a chat saved in the browser loses its photos and files. A message that is only a photo is missing altogether, so without a connection you read a chat with holes and nothing tells you so.
- **Smallest change:** The saved chat keeps every message with its photos and files. A photo shows the small copy the page had already loaded, a file its name and size.
- **Left out on purpose:** Chats with a connection, downloads, sign-in, pairing and the PIN page stay as they are.

# Side-Effects Review — Group: saved web chats keep their photos and files

**Version / slug:** `group-saved-chat-photos`

**Change class:** correction — corrects: observed: on 1 January 2027 a chat saved in the browser and read without a connection had lost its photos and files, and messages that were only a photo were missing — surface: the saved chats on the web page

## Summary of the change

The saved chat keeps every message with its photos and files. A photo shows the small copy the page had already loaded, a file its name and size.

## Composition

The single member is upgrades/side-effects/saved-chat-photos.md, with its plain record upgrades/side-effects/saved-chat-photos.eli16.md and its release fragment upgrades/next/saved-chat-photos.md.

## Decision-point inventory

Chats with a connection, downloads, sign-in, pairing and the PIN page stay as they are.

## 1. Over-block

None: nothing is refused.

## 2. Under-block

A second tab that already shows a saved picture keeps showing it until it reads the chat again, even if the server has refused the picture in the meantime.

## 3. Level-of-abstraction fit

Simplest sound route: In the store for saved chats in the browser, and where the page draws a saved chat.

## Framework generality

Who sees it: a person who reads a saved chat on the web, on a phone or a computer, while the agent cannot be reached or has not answered yet.

## 4. Signal and authority

The same people see the same chats. A picture is saved only from an answer the server gave to this signed-in browser, and only for a message that is in the saved chat. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. The page keeps what the server returned.

## 5. Interactions

The pictures lie in the saved chat itself. Sign-out, the end of a sign-in and the removal of a device erase them together with the words. An older tab can still save a chat without pictures; its words stay, and the next opening with a connection saves the pictures again.

## 6. External surfaces

Who sees it: a person who reads a saved chat on the web, on a phone or a computer, while the agent cannot be reached or has not answered yet.

## 6b. Operator-surface quality

Reading a saved chat asks for nothing and changes no permission. A tap on a saved photo or file says "Needs a connection" instead of doing nothing.

## 6c. Delight the user

A saved chat looks like the chat you know. The pictures use invented messages. The first two pairs show a message with a photo and a file, the last two a message that is only a photo and was missing before.

- Before: upgrades/side-effects/shots/saved-chat-photos/before-390.png

![Phone, a saved photo and a file, before](shots/saved-chat-photos/before-390.png)

- After: upgrades/side-effects/shots/saved-chat-photos/after-390.png

![Phone, a saved photo and a file, after](shots/saved-chat-photos/after-390.png)

- Before: upgrades/side-effects/shots/saved-chat-photos/before-1280.png

![Computer, a saved photo and a file, before](shots/saved-chat-photos/before-1280.png)

- After: upgrades/side-effects/shots/saved-chat-photos/after-1280.png

![Computer, a saved photo and a file, after](shots/saved-chat-photos/after-1280.png)

- Before: upgrades/side-effects/shots/saved-chat-photos/photo-only-before-390.png

![Phone, a message that is only a photo, before](shots/saved-chat-photos/photo-only-before-390.png)

- After: upgrades/side-effects/shots/saved-chat-photos/photo-only-after-390.png

![Phone, a message that is only a photo, after](shots/saved-chat-photos/photo-only-after-390.png)

- Before: upgrades/side-effects/shots/saved-chat-photos/photo-only-before-1280.png

![Computer, a message that is only a photo, before](shots/saved-chat-photos/photo-only-before-1280.png)

- After: upgrades/side-effects/shots/saved-chat-photos/photo-only-after-1280.png

![Computer, a message that is only a photo, after](shots/saved-chat-photos/photo-only-after-1280.png)

## 7. Multi-machine posture

The saved chat keeps the names and sizes of its photos and files. When the open chat loads a small picture, the same bytes are encrypted and put beside the saved words of that message. No request is added. A picture the server refuses for good, or whose message is gone, is removed.

## 8. Rollback cost

Revert the commit and reload the page. Chats saved with pictures stay readable for the page before this change; it does not show the pictures.

## Conclusion

The change is ready. In a trial with an invented chat the saved chat kept every message, photo and file name, and the live chat worked as before. A real chat is looked at after the installation. In Chromium with an invented chat of 24 messages, two of them only a photo, read without a connection: 22 messages and no picture before; 24 messages with their pictures after. In both widths the chat opens at its newest message, and the reader's place does not move when a picture is tapped, on "Try again", or when the live messages take over.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Chats with a connection, downloads, sign-in, pairing and the PIN page stay as they are.

## Evidence pointers

tests/integration/console-chat-outbox-browser.test.ts, tests/unit/console-chats-page.test.ts. In Chromium with an invented chat of 24 messages, two of them only a photo, read without a connection: 22 messages and no picture before; 24 messages with their pictures after. In both widths the chat opens at its newest message, and the reader's place does not move when a picture is tapped, on "Try again", or when the live messages take over.

## Seen before

On the web, a chat saved in the browser loses its photos and files. A message that is only a photo is missing altogether, so without a connection you read a chat with holes and nothing tells you so.

## Constitution check

The check completed on 1 January 2027 at 04:26 Pacific. One run checked 113 standards and made three remarks. One changed the wording of this paper; the program was not changed.

(1) **Least revelation.** A second tab that already shows a saved picture keeps showing it after the server has refused it. ANSWER: this is how a picture or a message on an open page behaves today, with or without this change: what stands on the screen is not taken back. The saved copy is removed at the refusal, so the picture is gone at the next reading in every tab. Sign-out and a removed device end the saved chat in every open tab at once, pictures included.

(2) **Nothing that mattered is silently lost.** A tab opened before the update can save a chat without its pictures. ANSWER: the photo itself is not lost; it lies with the agent, and the next opening with a connection saves the small picture again. It can only happen while a tab from before the update is still open. Before this change no saved chat had any picture.

(3) **Live proof before done.** The trials used a real browser with an invented chat. ANSWER: that is right. The conclusion said that saved chats are complete; it now says that the change is ready. The page is served by the installed program, so a real chat can show it only after the installation. To be looked at after the installation: a real chat with a photo and a file in the installed page, read again without a connection, a tap on both, and a sign-out; the author writes down what was seen. Until this is written down nobody is told that it works. If it does not hold, the commit is reverted; saved chats stay readable.

## Second-pass review

**Reviewer:** App Performance (non-author of the draft) read the code of all three revisions and tried the page in a real browser.

**Verdict:** PASS on the code of the final revision.

On 1 January 2027 the reviewer read the first revision and found two faults. A picture that arrived after the chat had been saved again was thrown away; this was seen in a real browser. And an answer that only says "not available right now" removed the saved picture. Two smaller points came with them: small photos without a small copy were never saved, and a picture already saved was written again at every opening. The second revision repairs all four, each with a case that fails without it.

The reviewer then opened the second revision at 390 and 1280 pixels with an invented chat and found an empty button frame behind every picture. The third revision takes the frame away, with lines the reviewer proposed and the builder put in. Because they are the reviewer's own, Codex Builder One read them: PASS. Codex Builder One remarked that every saved picture is labeled JPEG, also a small original in another format. The browser goes by the content of a picture here: the trial held a small PNG without a small copy, and it was drawn correctly in Chromium. Nothing else of the page differs between the second and the third revision; the reviewer compared them line by line.

In both widths the chat opens at its newest message with the pictures in place. The reader's place does not move on a tap, on "Try again", or when the live messages take over. After sign-out no chat and no picture is left.

Codex Builder One (non-author) opened the pictures of the final revision, all eight, on 1 January 2027: PASS. Before, the photo and the file are missing, and the message that is only a photo is not there; after, they stand in their places. The pictures are before-390.png, after-390.png, before-1280.png, after-1280.png, photo-only-before-390.png, photo-only-after-390.png, photo-only-before-1280.png and photo-only-after-1280.png.
