# Old notices rest, and a repair may try again

**Change class:** correction — corrects: observed: two reports of 2026-12-24 and 2026-12-25 (d30bd128, 812ef1a5) say that closed notices never leave a list that is written again at every change, and on 2026-12-25 a saved case of 2026-11-26 was found that would have kept one self-repair from ever running or reporting again — surface: the stored list of notices and the self-repair of the feedback settings

These two small changes share no file and are tested together.

An agent keeps a list of everything it ever wanted to tell its owner. Notices that were closed long ago stayed in the same file, and that file was written again each time anything changed. Now notices closed for more than a week move into a second file when the agent starts. They are still found, and nothing is deleted. Each change has less to write.

The agent also repairs some of its own settings. If such a repair gave up once, a note kept it from ever trying again, and nobody was told about a new fault. The note now counts for one day. The count of successful repairs stays, so a repair that is needed again and again is still told.

To undo both, revert the change. The second file stays where it is and is read again after the next update.

## Old closed notices move into an archive

An agent tells its owner about things that need attention. Each of these notices is kept in a list, also after it was closed, because it may come back or somebody may look it up.

The list lives in one file. When anything changes, for example one notice is closed, the whole file is written again. On one agent the file held 3,219 notices. More than half of them had been closed for over a week. All of them were written again at every small change, and the server had to wait each time.

It is like a doctor who copies out the whole card index of twenty years whenever one patient calls.

Now there is a second drawer. When the agent starts, notices that have been closed for more than seven days go into the second drawer. The agent still knows both drawers, so an old number is found as before. But when something changes, only the first drawer is written.

If an old notice comes back, it moves to the first drawer again. The second drawer is always filled before the first one is emptied. If the machine stops between the two steps, a notice lies in both, and the newer one counts. If the second drawer cannot be read or written, everything stays in the first one, and a line in the log says so. A broken second drawer is never written over.

What does not change: nothing is deleted, and the list looks the same.

If somebody goes back to an older version, that version sees only the first drawer. The second one stays where it is and is used again after the next update.

To undo the change, revert it.

## A self-repair that gave up may try again after a day

An agent can repair some of its own settings when it starts. If a repair does not work after a few tries, it gives up and tells the owner once. That is good, because it does not try for ever and does not send the same message again and again.

But it wrote "given up" on the case and kept that note for ever. If the same settings broke again a month later, the agent looked at the old note and did nothing. It did not repair, and it did not tell anybody. On one agent such a note had been lying there for a month.

It is like a workshop that once could not repair a bicycle and from then on refuses every bicycle of that customer without a word.

Now the note counts for a day. After that the agent forgets it, and a new fault is a new case. It is repaired, or the owner hears about it.

One thing had to be kept. If the same fault comes back three times within a day, the repair does not really help, and the agent must stop and say so. For that it counts the successful repairs. So only cases that were given up are forgotten, and the successful ones stay.

What does not change: how often it tries, the one notice for each case, and the settings themselves.

To undo the change, revert it.
