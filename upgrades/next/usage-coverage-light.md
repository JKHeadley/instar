# The cost page no longer makes the server count every request

## What Changed

The cost page asks the server which part of the token use is measured (`GET /usage/coverage`). To answer, the server read every single request row of the last months, and did nothing else meanwhile. The ordinary answer now leaves out the three figures that need this: the number of rows by status, the share matched by folder only, and the number of account mismatches. The cost page never showed them. The answer names what it left out, and `GET /usage/coverage?full=1` still gives everything.

## What to Tell Your User

Opening the cost page no longer makes me count every single request, which could stop me for some seconds. The page shows the same figures as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one computer with a ledger of 1.7 GB one such read stopped the server for 16.7 seconds on 2026-12-23. The old and the new answer were measured once more on the same database, outside the server, with the file already in memory: 1.6 and 2.5 seconds before, 10 to 13 milliseconds after, and all figures that both answers hold were the same. Read from the disk, the three table scans took 9.4, 8.4 and 4.1 seconds. With `?full=1` the server still stops for that time. The other reads the page makes from this ledger took at most 11 milliseconds. Its reads from two other ledgers were not measured, and the page has not yet been opened on a live server with this change.
