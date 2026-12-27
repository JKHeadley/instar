<!-- bump: patch -->
## What Changed

The end-to-end test of the outage notice no longer waits in real time before each reload of a server. Two of its cases now also check that the watchdog asks for that wait.

## What to Tell Your User

Nothing changes for you. Only one of our own tests is faster.

## Summary of New Capabilities

None. The watchdog itself is unchanged.

## Evidence

From the records of finished runs on the test machine, 26 December 2026: the file took 51 to 70 seconds since its first run at 15:09 Pacific time, 86 and 87 in two slow runs, and 92 to 98 in the three runs from 17:28 on. The same file alone on a second Mac, one run each: 46.9 seconds before, 31.6 after, with the same 25 cases; that is 15.3 seconds or 32.6 percent. On the test machine, where the file takes longer, 15 seconds are about a sixth. The rest is real work, because the test starts the real script many times. How much shorter a full run becomes is not claimed: the file shares the time with 13 other groups of tests.
