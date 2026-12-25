# The shared list of conversations is read in one go, and a record names who asks

**Change class:** correction — corrects: observed: on 25 December 2026 full reads of the shared conversation records listed the same two folders 182,400 times in 95 minutes and held the server for 15.5 seconds; on 25 December 2026 597,000 reads of the machine identity and 1.5 million path checks in 95 minutes stood in the record of calls that hold the server under the name of the helper only — surface: the reading of the shared list of conversations and the record of calls that hold the server

These two small changes share no file and are tested together.

An agent on several machines keeps one shared list of its conversations. To read it, the server looked into the same two folders again for every single entry and stood still meanwhile. It now looks once for the whole list and then judges each entry as before.

The server keeps a record of the calls that make it stand still. For three small helpers that many places use, the record did not say who asked for them. Now it does, so that the place that asks too often can be found and repaired.

To undo both, revert the change.

## The shared list of conversations is read in one go

An agent on several machines keeps one shared list of its conversations. Each machine writes its part into files, and each reads the parts of the others.

To read the whole list the server went through it entry by entry. For each entry it first looked into two folders, to see which files there are, and only then took the entry. The list has hundreds of entries, so it looked into the same two folders hundreds of times in a row, and nobody else was served meanwhile.

Now it looks once, takes all entries and then judges each of them in the same way as before. The rules for entries that contradict each other are the same. Only the way to fetch them has changed, and whoever wants a single entry still gets it as before.

To undo the change, revert it.

## The record of calls that hold the server says who asks

The server can do one thing at a time. When a call makes it wait, everybody else waits too. So it keeps a record: which calls made it wait, how long, and from which place in the program.

Three small helpers are used from many places: one reads who this machine is, one checks a path, one fetches the list of sessions. The record named only the helper. That is like a phone bill that says the telephone was used, but not by whom. The first two were used many times a second, and nobody could find out why.

Now the record adds who asked. If one of these helpers was asked by another of them, the first place outside is named. If the asker cannot be seen, the record says no more than before; it does not guess.

To undo the change, revert it.
