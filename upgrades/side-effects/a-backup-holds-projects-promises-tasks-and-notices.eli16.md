# A backup now holds projects, promises, tasks and open notices

Your agent can make a backup: when you or the agent ask for one, before every restore, and once a night if you have a second computer. It held who the agent is, whom it knows, and its jobs. It did not hold what the agent is working on: the projects, what it has promised you, its task list, and the notices still open. If those files were damaged or deleted, no backup could bring them back.

Now these four are in every backup, and so they are also in the copy that goes to a second computer at night if you have one. If you have only one computer, the backup lies on its disk: it helps when files are damaged or deleted, not when the disk itself breaks.

One thing had to be solved with it. Several computers of one agent tell each other what was promised, and each remembers how far it has read. A list that comes back from a backup is a little older. Another computer would have thought it already knew everything, and would have missed the next promises. So a restored list now counts as a new one, and everybody reads it from the beginning.

After a restore the agent must be restarted at once, because a running agent still holds the newer state in its memory and would write over what was brought back. The answer to the restore now says so.

To undo the change, revert it.
