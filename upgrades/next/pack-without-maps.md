<!-- bump: patch -->
## What Changed

The published package no longer carries source maps: 6,898 debug files, 67 MB on disk in every install, that nothing installed reads. A release build now writes the rule that leaves them out into the folder with the built code, because npm does not apply the repository's own rule there. The code and the type files still ship.

## What to Tell Your User

My installed copy gets about 67 MB smaller with the next update. Nothing I do changes, and there is nothing to set.

## Summary of New Capabilities

None. The package leaves out files that nothing uses.
