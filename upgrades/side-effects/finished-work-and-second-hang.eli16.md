# Finished feedback work is not repaired twice, and a second hang of a session is reported

**Change class:** correction — corrects: observed: on 26 December 2026 work items that were finished and closed still stood in the queue of the feedback fixer, so it could have repaired them a second time; after one notice about a quiet session, the watcher kept that session marked as reported for good, so a later and separate hang of the same session was never reported — surface: the feedback queue, its count on the dashboard and the choice of the next repair and the silence watcher, ActiveWorkSilenceSentinel

These two small changes share no file and are tested together.

When a reported fault was repaired, its work item was closed, but it stayed in the list from which the feedback fixer takes its next task. The fixer could have repaired the same thing twice. Now finished work leaves that list, and a new report about the same fault brings it back.

When one of my sessions shows nothing new for a long time, the conversation is told that it may be stuck. After that one notice the session was never looked at again. If it recovered, worked on and got stuck a second time, nobody heard of it. Now the second time is reported too, and the same hang is still reported only once.

To undo both, revert the change.

## Finished feedback work leaves the queue

A workshop has a board with cards. Each card is one thing to repair. The next free helper takes the card at the top.

When a thing was repaired, somebody wrote "done" in the big book. But the card stayed on the board. The next helper could have taken it and repaired the same thing again.

Now a card leaves the board as soon as the book says "done". It is not thrown away. It lies in the drawer, with a note that says when the work was finished. So nobody has to ask twice.

If somebody comes back and says "it is broken again", the card goes back on the board. And if a page in the book cannot be read, the card stays where everybody sees it. It is better to look once too often than to forget something. The big book itself is not changed by any of this; only the board is tidied.

To undo the change, revert it.

## A session that hangs a second time is reported again

Instar watches its sessions. When one shows nothing new for a long time, it first gets a small nudge, and if that does not help, the conversation gets a notice: it may be stuck.

After that notice the watcher put a mark on the session: "already reported". The mark is right as long as the session keeps hanging, because nobody wants the same notice every few minutes. But the mark was never taken away. A session could wake up, work for hours and hang again, and this time nobody heard of it.

Now the watcher compares two times: when the session last printed something, and what that time was when the notice went out. If the session has printed since, its next silence counts as a new one. If it has not, it is still the same hang, and a second notice is not sent.

To undo the change, revert it.
