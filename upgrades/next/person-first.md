# A message is read by a Codex session while it works, a person's first, and none is left unsent

## What Changed

A Codex session works on a long answer and two letters wait. A person writes: the message is typed at once, the letters follow, each as soon as the one before was read. The text before is not read yet: the message of the person comes next. A typed letter still stands in the line: Return is pressed once more; if it stands there after that, it is reported and nothing is typed on top of it. A question of Codex is open: nothing is typed and no key is pressed.

## What to Tell Your User

When you write to a Codex session that is busy, it now reads your message at once. It no longer waits behind messages from other agents. And a message that was typed but not sent no longer stays there.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A message to a Codex session that is working was typed only after the end of its present answer, one for each answer, in the order of arrival. The waits added up, and a person who wrote there would have stood behind every letter, also with a sentence that stops the work. Besides, a text whose Return got lost stayed in the input line until the next one was typed on top of it. New cases: whose message it is, with quoted and signed marks; a person from Telegram, Slack and the app goes before two waiting letters; letters go one by one while the session works; nothing is typed into a question, beside somebody's words or on top of an unsent text; Return again once and only on our own whole text; two messages of a person in their order and nothing twice; first after a server restart, and typed during the present answer there too; a waiting row that cannot be read stops nobody; the terminal of a session that has ended is not waited for; a place when letters are no longer taken. Joined with main of 2026-12-29, no case fails: 48 test files with 538 cases. Without the change 38 of the 39 cases of its own test file fail: 18 on what the program does, 20 only because the new function that tells a person's message from another does not exist there. The remaining case names what must not happen, and it did not happen before either. Types of the whole program are green. The terminal is a stand-in in these cases; the reader of the input line was also run over the recorded screens of a real Codex session. Two numbers show after two days whether it works: typed texts that stood longer than twenty seconds, and the middle wait of a letter, each before and after.
