<!-- bump: patch -->
## What Changed

While a second test machine is switched on and runs a change, the preferred machine takes waiting changes first that are apart from it. The log names each change passed over (`second-lane-passed-over`).

## What to Tell Your User

Nothing changes for you unless you use a second computer for testing. If you do, far fewer of its runs are lost.

## Summary of New Capabilities

With a second test machine switched on, the first one takes changes first that do not cost the second its run.

## Evidence

Seen on 25 December 2026, Pacific time: the second machine ran one change from 21:38:30 to 22:06:54, green; at 22:12:53 the landing was refused because a change that landed fourth had touched a file under `scripts/`. Calculated with the program's own rule on the 413 landings from 20 to 25 December, six waiting and four landings during a run: next two 36 percent of the chances land a change, next three 44, next five 30, this change 73.
