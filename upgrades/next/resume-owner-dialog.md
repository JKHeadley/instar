<!-- bump: patch -->

## What Changed

When a conversation was reopened under a different subscription login than the one that started it (any account swap: a wall rescue, an expired-login swap or a manual move), Claude Code now shows a question first: "This session belongs to another account", with the choices Exit Claude Code (the default), Change login, and Copy to the current login and continue. The agent did not recognise this question. Its choices have no numbers, so the agent read the pointer on the highlighted choice as the normal input box, typed its first message and pressed Enter, which picked Exit. The session closed straight away and the conversation never continued.

The agent now recognises the question while it waits for a session to start. It picks the choice that reads "Copy to <the current login> and continue", chosen by its words rather than its position. It checks on the screen that this choice is highlighted before pressing Enter. Claude Code then asks a second question, "Copy this session to <login>?", with Continue and Go Back (Go Back is the default). The agent waits for that question, picks Continue by its words, checks it is highlighted, presses Enter, and only then waits for the normal input box before sending the message. Claude Code's own note on that question says the conversation history is shared with the new account; all the logins the agent moves between belong to the same owner. If either question is worded differently, the Copy or Continue choice is missing, the second question does not appear, or the highlight does not land where expected, the agent presses nothing more, never types into the question, and records a clear warning. The question also always counts as a waiting menu, so no message is typed into it by any other path. Saved conversations are not edited; copying is done by Claude Code itself.

## What to Tell Your User

If a conversation sometimes closed by itself right after the agent switched it to another subscription, that is fixed. The agent now answers the "this session belongs to another account" question, and the copy confirmation after it, by continuing the conversation under the current login, and only then sends your message.

## Summary of New Capabilities

Conversations moved between subscription logins continue instead of closing at Claude Code's account question.

## Evidence

Reproduced 2026-12-11 on the Studio with claude 2.1.337: a resumed conversation under another login showed the question within 0.8 seconds and stayed on it (captured at 24 seconds); the default choice is Exit. Unit tests use the captured screen text (login replaced) and cover: the question read as a waiting menu and never as ready, the Copy choice and then the Continue choice selected by their words and confirmed only after a re-read, the second question at first showing no highlight, a reworded or missing second question (nothing more sent, reported), choices in a different order, a missing or reworded Copy choice and an unrecognised question (no keys at all, reported), a highlight that does not move (no Enter), the move limit, the folder-trust question left alone, a normal ready prompt unchanged, and the readiness wait answering the question before reporting ready.
