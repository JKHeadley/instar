# A green test result no longer waits for the deletion of its folders

## What Changed

When all tests of a change are green on a second machine, the result is handed out before the work folders are deleted. It used to wait about eight seconds for that.

## What to Tell Your User

Finished changes reach your agent a few seconds sooner.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation on both machines, the time from the end of a green run to the answer is read for seven runs. It was 7.6 seconds on average before; it must be under 2 seconds. Beside it is counted whether a next run was turned away because the machine was still busy: none is expected. One case runs the real order of steps with a deletion that takes time and one that fails: the leftover programs end first, then the result goes out, then the folders are deleted, and a failed deletion changes nothing about a green result. The other case runs the real service of the second machine: a red result is not given early, a green one is given at once, the next run is refused until the program has ended, and the result is recorded only once.
