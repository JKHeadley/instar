# A finished test run of an older version no longer blocks its machine

## What Changed

A finished test run that was sent under an older version is given up at once, and its machine takes the next change.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the next time the server changes its version while a run is under way on another machine, the time from the end of that run to the start of the next one there; reading only. Seen on 28 December 2026: a machine stood empty for seven minutes with a finished run of the older version. Seven new cases drive the real service over a restart at which it keeps the lead. Finished with another version, with other rules, or after a stop was already asked for: given up, no strike, waiting for a new run. The same when the pull request is closed: the place is free and nothing is sent again. Still running or no answer: the place is kept. Same version: taken in as before. The first four fail without the repair.
