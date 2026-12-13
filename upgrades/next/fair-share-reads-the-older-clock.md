<!-- bump: patch -->

## What Changed

Local Verify: deciding when a `main` verify goes ahead of waiting PRs now uses the same clock as the 3-hour "main unverified" check, the older of the shared clock and this machine's own. Before, a peer machine's green `main` verify could reset the shared clock, and this machine's own clock reached 3 hours before `main` was ever due, marking `main` suspect while PR runs went first.

## What to Tell Your User

Nothing to do. The main branch is checked on time on each machine, so it is no longer marked suspect for an hour while both test machines are busy.
