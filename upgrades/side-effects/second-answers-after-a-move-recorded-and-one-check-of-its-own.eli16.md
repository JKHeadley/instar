# Practice records second answers it would hold back, and that check gets its own switch

**Change class:** capability — ladder: entry: monitoring.standDown

These two small changes are tested together.

When a conversation moves to another machine, the old session can still answer, and a person gets two answers. A check for that runs in practice first. Now it writes down what it would have done, so that somebody can judge it before it does anything.

The check now has a switch of its own, and it is delivered off. When somebody switches it on, only a second answer is held back, and only when the first one is there and the other session has received the text. Switched off, the next reply goes out at once.

To undo both, revert the change.

## Practice mode records what it would have held back

A conversation can move from one machine to another. Sometimes the old session stays behind for a while and still answers, and the person gets two answers. The server has a check for that. It runs in practice first, so that the owner can see what it would do before it does it.

But in practice the check stopped before it had looked at anything, and it left no trace. A time of practice without a record teaches nothing.

Now the check looks while the reply goes out. The reply does not wait. Afterwards one row says: this reply would have been held back, or it would not, and the reason. If the messages could not be read, the row says that it is not known.

Nothing is held back in practice, and nothing is handed to the other machine. The row has numbers and fixed words, no text and no name. A "yes" says that all readings spoke for holding the reply back. It does not include whether the text would have arrived at the other session.

To undo the change, revert it.

## The check for second answers has its own switch

A conversation can move from one machine to another, and the old session can still answer. Then a person gets two answers. The server has a check that stops the second one, but only when the session on the new machine has answered already and has received the text of the second answer.

This check could not be switched on alone. It hung on a larger function that also stops the tools of a session and closes it. An owner who wanted only one answer had to take everything.

Now the check has its own switch. It is delivered off, and no update writes a value. When it is on, only this check holds something back. That is also so where an owner has written that the larger function is off, which an owner may not expect: this switch counts by itself. When it is switched off, the very next reply goes out, without a restart.

Nothing is lost: a held text is typed in at the session that now has the conversation, with one line that says to use what is still missing. Each held reply leaves one row with the conversation number, the machines and the number of that message. The row has no text and no name. Whenever the server cannot tell, the reply goes out.

To undo the change, revert it.
