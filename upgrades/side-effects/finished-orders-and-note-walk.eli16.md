# Finished orders stay finished at a takeover, and old notes are no longer searched daily

**Change class:** correction — corrects: observed: Orders closed while another computer took the lead came back as open.; Once a day the source check read through the saved notes and reported statements without a source. Most of those findings were wrong, and the report kept them for good. — surface: orders between the sessions of one agent and the daily source check and its report

These two small changes share no file and are tested together.

Two people share a notebook with tasks. One goes home, and the other copies the open tasks and writes moved on the old page. If somebody ticks off a task in between, the tick stays on the old page. Now the second person reads the old page once more while writing moved on it, and a late tick is copied too.

A librarian went through all the old notebooks every evening and put a red slip on each page without a source. Most slips were wrong, and nobody took them out again, so others were sent to mend pages that were right. Now the librarian opens a notebook only when somebody asks for it. New pages are still looked at when they come in.

To undo both, revert the change.

## A closed order stays closed when another computer takes over

Two people share a notebook with tasks. When one goes home, the other copies all open tasks into a notebook of their own. Then they write on the old page: "moved".

Now imagine that somebody ticks off a task on the old page just after it was copied and just before "moved" is written there. The tick stays on the old page. In the new notebook the task is still open, and somebody does it a second time.

The same happened with the orders that the sessions of an agent give each other, when another computer took the lead. The closing was not lost, but it stood in the wrong place, and nobody looked there.

Now the second person reads the old page once more when writing "moved" on it. If there is a tick that was not copied, they copy it too. And whoever wants to tick off a task on a page that already says "moved" is sent to the new notebook.

Nothing new is switched on by this, and nobody gets a new message.

To undo the change, revert it.

## The daily source check no longer walks through old notes

Once a day the source check went through the saved notes and looked for statements that name a person without a source. Most of what it found was wrong, and its report never let go of old findings. Agents were asked to repair notes that needed no repair.

The daily run no longer walks through notes. It still looks again at messages, memory saves and note saves that could not be checked at the time, and it still writes its report. A file is read when somebody names it, as before.

Saves made by a shell command, and notes of sessions without a check before saving, are noticed only when somebody names the file. The old findings go with the first run after the installation, up to a day later; until then the status and the line at session start still show them. Starting the check by hand removes them at once.

To undo the change, revert it. The walk through old notes would then start again from the beginning.
