# Saved web chats keep their photos and files: side effects

**Change class:** correction — corrects: observed: on 1 January 2027 a chat saved in the browser and read without a connection had lost its photos and files, and messages that were only a photo were missing — surface: the saved chats on the web page

Tier 1. Runtime file: Four scripts of the dashboard and two of its test files change. The server and its access rules stay the same.. Test file: tests/integration/console-chat-outbox-browser.test.ts, tests/unit/console-chats-page.test.ts.

- **Harm removed.** On the web, a chat saved in the browser loses its photos and files. A message that is only a photo is missing altogether, so without a connection you read a chat with holes and nothing tells you so.
- **Smallest change.** The saved chat keeps every message with its photos and files. A photo shows the small copy the page had already loaded, a file its name and size.
- **Left out on purpose.** Chats with a connection, downloads, sign-in, pairing and the PIN page stay as they are.
- **Over-block and under-block.** A photo is saved only after the chat has shown it once. A photo above 200,000 bytes for which the server makes no small copy shows its name instead. The same photo in two messages is shown as a picture only in the one that loaded it. A photo whose shape is not known stands in a square space.
- **Failure.** If a picture cannot be saved or read, its name stands there and the words of the chat stay. If the browser has no room, the pictures go first and the words are saved again. A passing failure of the server removes nothing.
- **Does the server wait?** The open chat does not wait for the saving. No new clock runs.
- **Layer and authority.** The same people see the same chats. A picture is saved only from an answer the server gave to this signed-in browser, and only for a message that is in the saved chat. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The saved chat keeps the names and sizes of its photos and files. When the open chat loads a small picture, the same bytes are encrypted and put beside the saved words of that message. No request is added. A picture the server refuses for good, or whose message is gone, is removed.
- **External surfaces.** Who sees it: a person who reads a saved chat on the web, on a phone or a computer, while the agent cannot be reached or has not answered yet.
- **Rollback.** Revert the commit and reload the page. Chats saved with pictures stay readable for the page before this change; it does not show the pictures.
- LIVE: on with the installation

## Seen before

On the web, a chat saved in the browser loses its photos and files. A message that is only a photo is missing altogether, so without a connection you read a chat with holes and nothing tells you so.

## Constitution check

The check completed on 1 January 2027 at 04:26 Pacific. One run checked 113 standards and made three remarks. One changed the wording of this paper; the program was not changed.

(1) **Least revelation.** A second tab that already shows a saved picture keeps showing it after the server has refused it. ANSWER: this is how a picture or a message on an open page behaves today, with or without this change: what stands on the screen is not taken back. The saved copy is removed at the refusal, so the picture is gone at the next reading in every tab. Sign-out and a removed device end the saved chat in every open tab at once, pictures included.

(2) **Nothing that mattered is silently lost.** A tab opened before the update can save a chat without its pictures. ANSWER: the photo itself is not lost; it lies with the agent, and the next opening with a connection saves the small picture again. It can only happen while a tab from before the update is still open. Before this change no saved chat had any picture.

(3) **Live proof before done.** The trials used a real browser with an invented chat. ANSWER: that is right. The conclusion said that saved chats are complete; it now says that the change is ready. The page is served by the installed program, so a real chat can show it only after the installation. To be looked at after the installation: a real chat with a photo and a file in the installed page, read again without a connection, a tap on both, and a sign-out; the author writes down what was seen. Until this is written down nobody is told that it works. If it does not hold, the commit is reverted; saved chats stay readable.

## Framework generality

Who sees it: a person who reads a saved chat on the web, on a phone or a computer, while the agent cannot be reached or has not answered yet.
