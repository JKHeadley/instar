# A letter that waited behind a menu is no longer lost when its session is replaced

Sessions of an agent can write letters to each other. A letter is typed into the window of the other session. Sometimes a menu is open there, a question that waits for a key. Typing into it could choose an answer by accident. So the letter waits until the menu is closed.

While it waits, a second check leaves it alone. This check looks five minutes after each delivery whether the letter was really read. For a waiting letter that would be too early.

The fault: a session can be replaced while the letter waits. The new session must not simply get the text that was meant for the old one, so the waiting text is thrown away. That is right. But the letter still carried the mark "waits", and so the second check left it alone for ever. The letter was lost, and nobody was told.

Now the check asks one question first: is anything still waiting for this session? If yes, nothing changes. If no, it waits five more minutes, because the letter may just have been typed. Then it treats the letter like any other: not read means sent again once, and if that does not help either, the sender is told.

To undo the change, revert it.
