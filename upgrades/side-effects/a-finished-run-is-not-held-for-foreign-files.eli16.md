# A finished run is not held for the files of others, and two reminders say what helps

**Change class:** correction — corrects: observed: a finished autonomous run was held for files that other sessions had made in the shared folder; a scheduled session could not acknowledge an upgrade, because it could not find the program by name, and the reminder kept returning; each handover opened another notice for the same job even when a review was already pending — surface: the check that decides whether an autonomous run may finish and the upgrade reminder at the start of a session and the notice about a missed job

These three small changes share no file and are tested together.

Before an autonomous run may finish, a check looks for new documents and scripts that nobody planned. It also counted files that other conversations had made in the same folder. Now such a file is left out if a record shows that another conversation made it. If the check cannot tell, it still counts the file.

An upgrade reminder could keep coming back, because a scheduled session could not find the program that clears it. The reminder now shows your agent how to use the installed copy directly. It looks again at every start, so this also works after the agent moves to a different home.

When another machine takes over scheduled work, repeated questions about the same job now renew one notice. Older duplicates may still have to be closed by hand. Marking a notice done allows it to open again. Choosing "won't do" keeps it closed for 30 days.

To undo all three, revert the change.

## A finished run is not held for the files of others

An agent can work alone for hours. Before it may say "finished", a check looks at what is lying around: new documents and scripts that nobody planned. If it finds some, the agent must build them, or ask, before it may stop. That is a good check.

But several conversations often work in the same folder. The check did not know who had made what. It is like a caretaker who lets nobody go home until the workshop is empty, and makes you clear away your neighbour's things too.

Now the workshop has a list at the door: who put which thing there, and when. The server writes it by itself whenever a file is written with the file tools. It holds only the place, the conversation and the time, never what is in the file.

If the list shows clearly that a thing belongs to somebody else, you may go. If the list says nothing, or is torn, or both of you have used the thing, it counts as yours, as before. So a gap in the list does not open the door.

Things made by a command, and not with the file tools, are not on the list. They still count.

It was tried with made-up files.

To undo the change, revert it.

To undo the change, revert it.

## The upgrade reminder names a command that works

After an upgrade, the agent reads a guide, tells you what matters and records that it has finished. The last step clears the reminder. On 20 December a scheduled session got as far as the instruction to acknowledge the guide but could not find the program named in it. The reminder returned even though the agent had already read the guide.

A scheduled session can have a shorter list of places to look for programs than a terminal you open yourself. The agent already has an installed copy it can use. The reminder now looks for that copy and the program needed to run it. If both are present, the instruction includes their full paths and protects special characters in folder names.

The lookup happens when the session starts. That matters if a script moves to a second machine or the installation changes. The next session uses the files it finds in its own home. If either file is missing, the original short command remains available. The reminder never downloads a program or marks a guide complete by itself.

To undo the change, revert it.

## One notice for a missed job

When one machine takes over scheduled work from another, it may be unclear whether a job ran. Running it again could repeat work that already finished. The scheduler asks for a review so someone can decide what to do.

On 26 November up to 16 notices were open for one job. Every handover had added another item to the list. A person looking at the list had to work out whether each entry represented a separate decision.

New notices now follow the job. A later handover updates the same item, and the history still records each handover separately. When a successful run settles the question, the scheduler closes the current item and the older form for the most recent handover. Older copies from earlier handovers stay on the list until someone closes them.

How you close a notice matters. If you mark it as done, the next handover can reopen it when the job needs review again. If you choose "won't do", the notice stays closed for 30 days, even if the same job misses another run during that time.

To undo the change, revert it.
