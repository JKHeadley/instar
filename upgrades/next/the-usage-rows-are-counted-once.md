# A server start no longer counts all usage rows again

## What Changed

When the table is opened, the server looks whether the number of its rows is written down. If it is, that number is taken. If it is not, the rows are counted once and the number is written down. Until now the count ran every time, and its result was dropped when a number was there.

## What to Tell Your User

The server starts a little sooner, and the start no longer grows with the size of the usage table.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the time the server needs at its first start to open the usage table. One case, red without the change on its assertion: a table is opened twice, the first opening counts once and the second not at all, and both give the right number. The other cases of the file hold as before that the number follows rows that are written, repeated or removed.
