# Old closed notices move into an archive of their own

## What Changed

The list of notices kept every closed one in the file that is written again at each change. Notices closed for more than seven days now move into an archive file at the next start. They can still be found by their number.

## What to Tell Your User

Nothing to do. Old closed notices are still there, and the agent has less to write each time something changes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on one agent on 25 December 2026 at 05:18 Pacific: the first move takes 1,820 of 3,219 notices; the first file shrinks from 3,846,173 to 1,754,060 bytes and the archive gets 2,092,132 bytes. One write takes 6.3 ms instead of 13.7 ms (middle of 30). The tests cover the move, a stop between the two writes, a reopened old notice, a declined one that is seen again, a broken archive, a full disk, double entries in the first file, and an alias shared by an old and an open notice. A copy of the real list was also moved by the real code: all 3,219 rows are the same afterwards, character by character, none stands in both files, and all 1,777 other names still find their notice, also after a second start.
