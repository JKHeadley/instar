# The record of blocking calls names who asked

## What Changed

Every five minutes the server writes down which calls held it up longest. Many places read a terminal through one shared helper, and the record named only that helper. It now also names the place that asked, which the record could not show before. The number of calls and the times are measured as before.

## What to Tell Your User

When I am slow to answer because of many small waits, my own log now says which part of me asked for them.

## Summary of New Capabilities

None. One line of an existing log says more.

## Evidence

Measured on one machine on 25 December 2026: 1,176 blocking terminal reads in five minutes, 5.8 seconds, the largest line of the record, and about forty places in the code that could have asked for them.
