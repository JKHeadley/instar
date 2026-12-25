# The kept copy of an update stays out of the history of the agent

## What Changed

The hourly backup no longer takes in the kept copy of the installed version.

## What to Tell Your User

Nothing to do. If git has already taken in an older copy, those files stay there until that copy is replaced, and one last long clean-up may still come.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two reports of 22 and 23 December 2026. In one a start took 415 seconds; in the other about 35,000 files of the copy were in git and the server was started again and again. New tests with a real git: after a complete add, no file of the copy is in the list of git; a copy without the rule file gets it at the next check and is not built again; a restore from a copy with the rule file works and is accepted afterwards; when the file cannot be written, there is one warning and the copy is made all the same. Three cases fail on the code of today, each for its own reason.
