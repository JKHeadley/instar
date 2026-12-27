# Old notices close, lasting wishes survive a slow server, and an unused helper is gone

**Change class:** capability — ladder: not applicable: removes an unused helper and corrects two faults without adding a new switch

These three small changes share no file and are tested together.

When a working session shows no progress for a long time, a note goes on the attention list. Nobody took the note off again. Now it closes by itself when the session goes on or has ended.

When the server answers a starting session too late, the session now gets the list of lasting wishes from the last time, at most a day old, and says from when it is. Without such a list one line says that the wishes could not be loaded.

A helper for connecting agents was never called by anything, but it stood in the public list of components. It is gone. Connecting a computer works as before.

To undo all three, revert the change.

## A notice about a stalled session closes itself

Your agent watches its working sessions. When one shows no progress for a long time, it writes a note on the attention list: this one might be stuck.

But nobody took the note off again. The session went on or finished, and the note stayed. After a while there were many notes about sessions that did not exist any more. Whoever looked at the list saw worries that were long over, and a real one was hard to find among them.

Now the watcher tidies up after itself. On each round it looks at its own open notes. If the session has ended, the note is closed. If the session has moved on, the note is closed too. The note is not deleted; it is marked as done, with the reason.

If the watcher cannot tell, it leaves the note open. That is so when the terminal service does not answer, or when the state of a session is unclear. After a restart it first looks once and needs a second look before it speaks of progress.

To undo the change, revert it.

## Lasting wishes are there at the start of a session even when the server answers late

Your agent learns how you like things, and reads those wishes whenever a session starts. It asks its own server for them and waits four seconds.

On a very busy machine the server sometimes needs longer. Then the session went on without your wishes. Nothing told it that something was missing.

Now the server keeps the last list it gave to each of your conversations. If it answers too late, the session reads that list and says from when it is.

An old list can be wrong, so there are limits. It is at most a day old. If any file behind it has changed since, for example because you took a wish back, it is not used. It is only for your own sessions, and only for the same conversation.

If there is no list that fits, the session now says in one line that your wishes could not be loaded. It no longer goes on in silence.

To undo the change, revert it.

## An unused helper for connecting agents is gone

If you have already linked a computer to your agent, you can keep using it as before. The update leaves your local files, registered machines and connection settings alone. You do not need to repeat setup.

An early design described a helper that would copy an agent from a Git repository. That helper had its own tests and a place in the public list of components. The command that people actually use to join a machine took a separate path. It already knew how to choose the destination folder and fetch the repository itself.

We checked where the helper was used before removing it. Only its own tests called it. No setup command used it. A comment also described a way to connect with a code, but the helper never implemented that step. The existing pairing process works separately.

We removed the unused file and its entries in the component list and internal checks. The same command still accepts a Git address.

To undo the change, revert it.
