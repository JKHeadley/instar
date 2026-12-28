# A project that is worked on reads "Moving", and the fixer reads releases again

**Change class:** correction — corrects: observed: on 2026-12-27, a project whose session had worked a few minutes before stood on the Work page as quiet since the day before; the feedback fixer called every fault of our own code "could not be compared with main", because its list of release tags was refused, seen on 27 December — surface: such a project reads "Moving" instead of "Quiet since" and the feedback fixer and its status

These two small changes share no file and are tested together.

The Work page no longer says that a project is quiet while its session is working on it: such a project now reads "Moving".

Your agent can repair faults of its own code, within the daily limit you have set. A refused read had stopped it from finding any fault ready for repair. That works again, and the daily limit still decides.

To undo both, revert the change.

## A conversation that works does not read as quiet

The Work page shows how each project is doing. One row said "Quiet since yesterday". In truth somebody had worked on that project a few minutes before.

How could that be? The page looked at two things: when somebody last wrote in the project's conversation, and what the daily check had seen. A session can work for hours without writing a word there. So the page thought it was asleep.

But the page knew better. In the same row it can say what was last worked on, because each session keeps short notes about its work. Now the page uses the time of those notes too. If the session worked within the last day, the row says "Moving".

Only the session's own work counts. A letter that merely arrived is not work. A project that you paused stays paused, whatever the notes say. And the notes of a conversation that belongs to another person, or to a shared place, are not read at all.

The notes are written by the agent. The page has always called them its own summary, and it still does.

To undo the change, revert it.

## The feedback fixer can compare a fault with its release again

The feedback fixer can work on faults of our own code. Before it starts, it checks that the file with the fault is still the one of the release in which the fault was seen. Otherwise the fault may be repaired already.

For this it needs the list of releases. It asked for the list with its GitHub sign-in. A guard in our own code does not allow a sign-in on a pure read, and refused. The fixer swallowed the error and said that the fault could not be compared. So no fault could ever become ready.

The list of releases is public. The fixer now asks for it without a sign-in, and the guard has nothing to refuse. When it fetches code or publishes a repair, it signs in as before.

Nothing starts because of this alone. The daily limit still decides whether a repair may begin.

For example, think of a visitor who shows a key at the door of a public library and is turned away because of the key. Without the key the visitor simply walks in.

To undo the change, revert it.
