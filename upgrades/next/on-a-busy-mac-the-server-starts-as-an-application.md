# On a busy Mac the server starts in the class for applications

## What Changed

On macOS the lifeline now starts the agent's server in the class for applications, so that it should wait less behind builds on a busy Mac.

## What to Tell Your User

On a busy Mac your agent should stand still less often. There is nothing to set.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On a busy Mac (load 56 to 59), the same small work side by side, in rounds of 12 seconds: in the ordinary class it waited 942 and 677 ms in all, the longest single wait 112 and 101 ms; started through the macOS program it waited 0 ms. The main thread ran at priority 46 instead of 31; programs it started stayed at 31. A second person measured the same work at the same time: 98 to 99 percent of a processor instead of 22 to 29.
