# A restored copy of an agent finds its place, and an idle second test machine says why

**Change class:** correction — corrects: observed: on 25 December 2026 a made-up backup that held only the inside of the folder of an agent was recognised by the setup wizard, and the restore ended there; on 25 December 2026 at 21:17 the second test machine was switched on, three independent changes waited, nothing started, and the log held no line about it — surface: the setup wizard, restoring an agent from GitHub and the log of the test queue, for a second test machine that is switched on

These two small changes share no file and are tested together.

A backup of an agent on GitHub can hold only the inside of its folder. The setup wizard recognised such a copy but could not put it in place, so the restore ended there. It now puts the copy into the folder of the agent and adds new settings, a new key and the ordinary instructions. An agent that is already there is never touched.

We test every change on a fast computer before it goes in, and a second one can help while many wait. When it was switched on, nothing happened, and the program did not say why. Now it writes its reason into its log, once, and again only when the reason is another one.

To undo both, revert the change.

## A restored copy of an agent is put into its place

An agent can keep a backup of itself on GitHub. If the computer is lost, the setup wizard can fetch the agent back from there.

There are two kinds of such backups. One holds the whole folder of the agent. The other holds only the inside: who the agent is, what it remembers, what it does. With the second kind, the wizard said so far: "I have found your agent, but I cannot put it in its place." It is like getting all the furniture back after a move and finding nobody who carries it into the house.

Now the wizard carries it in. It makes the folder of the agent and puts the copy into it, as a whole, with its history. If an agent of that name already lives on this computer, nothing is touched, and the wizard asks for another name.

Two things are never in such a backup, for good reasons: the settings and the keys. The setup makes them new. It also notes in the restored folder that the new keys must not go into the next backup.

The instructions of the agent are not in it either. The setup writes the ordinary ones. What somebody had added to them by hand is only on the old computer, and the wizard says so.

If instructions or settings are there, they stay as they are.

This was tried with made-up copies only. No real backup was opened.

To undo the change, revert it.

## The log says why the second test machine starts nothing

We test every change to our program on a fast computer before it goes in. Since today a second computer can help while many changes wait. It only takes a change under certain conditions: the first computer must be busy, enough other changes must be waiting, the change must not touch the same files as the others, and so on.

On the first evening we switched it on, and nothing happened. Everything looked right. The program had a reason, but it kept it to itself. It took several minutes of reading the program to find it: a leftover from an older way of working was still there, and as long as it is, the second computer stays off.

Now the program writes down its reason. One line in its log, for example "an old pair state is still loaded" or "fewer than three changes are waiting". It writes the line once and then only again when the reason is a different one, so the log does not fill up.

Nothing else changes. The same changes are tested on the same computers, in the same order. If the second computer is switched off, which is the normal case, the program writes nothing at all.
