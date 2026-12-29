# Unchanged records are read once, not again at every question

## What Changed

The server keeps its last complete read of a record in memory and reads the files again only when one of them has changed.

## What to Tell Your User

Your agent stands still less often when it looks up the state of its projects.

## Summary of New Capabilities

None. An existing read is repeated less often.

## Evidence

On a copy of a record file, one read cost 14 milliseconds and a kept answer less than 0.01. Kept entries take about three and a half times the size of the files: at the limit of 32 MB about 110 MB for one kind of record. One case counts the reads: two files, several questions, two reads. It then adds a line, moves the file into the archive and writes a new one, and each time the very next question sees it. A caller that empties its own list does not harm the next one, and the smaller limit of a caller still counts. One case breaks a line and sees that such a read is never kept. Only the first fails without the change.
