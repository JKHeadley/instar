# One backup a night goes to another computer of the same agent

Your agent keeps backups of itself, but on the same computer. If that computer breaks, the backups go with it.

Many people run their agent on two computers. Now each one sends a copy of its backup to the other, once a night.

The copy travels locked, and only the receiving computer has the key. Before it says yes, the receiving computer looks whether it has room and is not busy. Then it fetches the copy in small pieces. If the line breaks, it goes on later where it stopped.

When all pieces are there, it opens the copy once and compares every file with a check value. Only if all are right does the copy count. The newest three stay. A damaged copy is thrown away and never replaces a good one.

If a computer is lost, your agent on the other one can open the newest copy and restore from it. That replaces the files on this computer with the ones from the copy, so a backup of the present state is made first.

Your settings file and stored passwords are not in the copy. The agent names what is missing, so nothing surprises you later.

With one computer, nothing changes.

To undo the change, revert it.
