<!-- bump: patch -->
## What Changed

In a counted Local Verify run the test workers no longer pass their name to the operating system. On a Mac they therefore no longer appear in the list of running apps.

## What to Tell Your User

Nothing changes for you. Only our own test runs use the computer less.

## Summary of New Capabilities

None. Runs by hand are unchanged.

## Evidence

Measured on 26 December 2026. On the test machine, launchservicesd, callservicesd and contentlinkingd together used about 2.7 cores during the run at 15:52 Pacific time; about 97 entries stood in the list of running apps. On a second Mac, one small Node program with a name: one entry in the list; the same program with this file loaded first: none. Setting the name took 9.5 milliseconds in the middle of 15 starts, with the file 0.01. At 16:03 the browser on the test machine was closed. In the next run, at 16:06, the same services used about 0.8 of a core (57, 20 and 3 percent; one reading of 25 seconds). Both figures were measured before this change. The gain itself is not proven yet: the first full run after the landing proves it, with the same three services read again.
