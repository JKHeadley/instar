# One valid no to an unread command, and a retried project is not called parked

**Change class:** correction — corrects: observed: on 28 December 2026 the hook for permission questions wrote two answers into one output and running sessions stood still, and a project that was started again by itself stood on the list of the owner as parked while its own detail view said that it was not — surface: running Claude Code sessions and the list of projects of the Chief of Staff

These two small changes share no file and are tested together.

Sometimes Claude Code cannot read a command of your agent safely and asks about it. Nobody was there to answer, and the session could stand still. Now the command is refused at once, and your agent says in plain words what it wanted to do.

The page Needs you is meant for things that only you can decide. Until now a project could stand there as parked although your agent was still trying it again by itself. Now the list looks at the same finding as the page of the project. A project that has really stopped still stands there.

To undo both, revert the change.

## One valid no to a command that could not be read

Your agent works in sessions that are not asked before every step. One question comes all the same: when Claude Code cannot read a command safely, it stops and asks.

A small program, a hook, was meant to answer such questions. It had a mistake. It wrote its answer twice, and Claude Code accepts only one. So the question stayed open, and the session stood still until Claude Code gave up on it.

Now the hook writes one answer, and the answer is no. The command does not run. The session is asked to say in plain words what it wanted to do and to what. It can then go on, and somebody can look at it.

The hook does this only when four things are certain: it is a permission question, it is about a shell command, the session skips prompts, and Claude Code offers no rule to choose from. If one of them is missing, the hook says nothing, and Claude Code does what it would do without the hook. It never says yes, and it does not read the command.

For example, think of a messenger who gets an order in handwriting nobody can read. He does not guess, and he does not wait at the door all day. He says that he will not do it and asks what was meant.

To undo the change, revert it.

## A project that is tried again is not listed as parked

In a school there is a repair corner. When a bicycle does not run, a child tries again every few hours. In the notebook at the bicycle it says: “Tried four times, next try at six o’clock.”

By the door hangs a list for the teacher. On it stand the bicycles nobody works on any more. Whoever wrote the list only counted: “Four tries, still broken. So it has been given up.” They had not looked into the notebook.

So the teacher read every morning: “Please decide what happens to the red bicycle.” They walked over and found a child who was just picking up the spanner.

Now whoever writes the list looks into the notebook first. If it says that somebody is still trying, the bicycle does not go on the list. If there is no notebook, everything stays as it was: after too many tries it goes on the list.

And an old note does not count for ever. If nobody has written anything for a while, the list no longer relies on it.

To undo the change, revert it.
