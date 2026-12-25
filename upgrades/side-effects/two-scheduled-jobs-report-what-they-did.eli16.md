# Two scheduled jobs report what they really did

An agent has small jobs that run by the clock. One writes the most important things the agent knows into a file. Another one refreshes a map of the project. At the end each job says in one sentence what it did.

The first job got an answer from the server, for example: 34 entries written. It passed that answer through a command that changes certain characters on the way. After that the answer was no longer readable, and the script took this as zero. So it said "nothing to export", 239 times out of 239, while the file was written correctly each time.

The second job had lost some quote marks on the way. Its sentence could never be built, so it always printed the spare sentence "done". It would have said so after a failure as well.

It is like a postman who delivers every letter and writes in the book each evening: no letters today.

Now the answer is handed on without a change. Both jobs print the real numbers. If the server refuses, the job counts as failed, so that somebody can see it.

Agents that already exist get the new scripts with the update. The updater compares the old script letter by letter. If somebody has changed it, it stays as it is.

What does not change: what the jobs do, when they run, and whether they are switched on.

To undo the change, revert it.
