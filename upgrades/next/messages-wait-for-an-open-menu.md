# A message waits while a menu is open in its session, and a person can still answer it

## What Changed

A message for a session that shows a menu waits until the menu is closed and then goes in by itself. Whoever types in the dashboard or on the phone can still answer the menu. A nudge for a silent session no longer presses Enter on a menu.

## What to Tell Your User

If your agent stands at a question of its program, your message is not lost. It goes in as soon as the question is answered or closed.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before this change, twelve new or changed cases fail: messages of every kind land in the menu, a late Enter follows, both nudges press Enter on it, and the input of a person cannot be told from any other. The new cases send a letter, a chat message and the text of a helper to a session with an open menu. Nothing is typed. A person then answers and gets through. The server process is replaced, and all messages go in afterwards, in their order. A message whose session was replaced is not typed into the new one and is reported. A menu that opens between the paste and its Enter gets no Enter.
