# Three checks keep what they judged, and a short message reaches Codex unchanged

**Change class:** correction — corrects: observed: on 28 December 2026 the records of three model checks held only sizes and fingerprints of what was judged, so nobody could say afterwards whether a verdict was right, and on 28 December 2026 Codex completed a word of a typed one-line message, so that a piece of a command in it arrived with the name of a skill — surface: the local record of model decisions on a development agent, and what is written to a Codex session

These two small changes share no file and are tested together.

Your agent decides as before. On an agent that is used to develop the software, three checks now keep what they were shown and what they answered, so that somebody can see later whether they were right. Keys and passwords are masked, the copy stays on that machine and is removed after 14 days. On your own agent nothing more is kept.

When a short message came in for a Codex session, the server typed it key by key. Codex helps people who type and offers names of skills and files, and it put such a name into the message. The session then read something that nobody had written. Now every message for Codex is pasted in one piece. What you type yourself in the terminal view is typed as before.

To undo both, revert the change.

## Three checks keep what they judged, masked and on this machine only

Imagine three judges in a small office. One says whether a machine is stuck. One notes what a new letter changes in a story. One says whether a sentence was really spoken by the person it names.

After each case they write a line into a book. But the line only said: "The letter had 412 words. I decided yes." If you ask a week later whether that was right, nobody can tell, because the letter is gone.

Now each judge also puts a copy of the letter and the full answer into a locked drawer. Before that, somebody covers every key and password with black tape. If the tape does not stick, no copy goes into the drawer, and the book says that it is missing.

The drawer stays in this office. Visitors can read the book, but nobody shows them the drawer. After 14 days it is emptied.

Until now the first words of the answer stood in the open book. An answer can quote a letter, so these words are gone from there.

The judges decide exactly as before. And only an office where the software itself is being built has such a drawer at all.

To undo the change, revert it.

## A short message reaches a Codex session as it was written

When a message comes in for a session, the server puts it into the input line of the program that runs there. It had two ways to do this. A message of several lines was pasted in one piece. A message of one line was typed, key by key.

Codex helps people who type. When it sees certain signs, such as a dollar sign, it offers names of skills and files, and it can put such a name into the text. That is useful for a person at the keyboard. For our messages it was harmful. A message with a small piece of a command in it arrived with a foreign word in the middle. The session then read something that nobody had written.

We tried the same message twelve times with a real Codex. Typed, three of six arrived. Pasted, six of six arrived, and every one was unchanged.

So every message for Codex is now pasted, no matter how short it is. Codex does not try to complete a pasted text.

There are two exceptions. The server sometimes sends a command of Codex itself, for example to clear a goal. Such a command begins with a slash, and Codex only carries it out when it is typed. These stay as they were. A message can never be mistaken for one, because every message begins with a mark in square brackets.

The second exception is what you type yourself in the terminal view of a session. There you can answer a question of Codex with a figure or a letter. Such an answer has to arrive as a key, so it is typed as before.

For you this means: a message you send to a Codex session arrives as you wrote it. Nothing changes for sessions that run on Claude.

A pasted message is sent about one and a half seconds later than a typed one. Long messages have always had this short wait.
