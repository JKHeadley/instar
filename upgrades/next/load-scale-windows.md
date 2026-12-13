<!-- bump: patch -->
## What Changed
Five tests that give the code under test a short real-time window (a 200 ms lease, a 1 s cleanup deadline, a 2 s request deadline, a 30 s command timer, presence timers sped up 100 times) now stretch that window by the same load scale their waits already use. Numbers that must keep their order, such as a lease and the wait that outlasts it, are stretched together. Test files only.

## What to Tell Your User
Nothing changes for you. Fewer updates should be held up by a test that only failed because the machine was busy.

## Summary of New Capabilities
No new capability.

## Evidence
On 12 Dec 2026, 10 of 13 passing Studio main checks needed at least one failed file run again alone (19 occurrences, 18 files). Ten of those occurrences were short real-time windows set by the test. This change covers five: realtime-lifecycle, presence-proxy, detector-canary-cleanup, telegram-origin-worker-recovery and nuke-c-min. Three more named in the diagnosis already have longer windows on main.
