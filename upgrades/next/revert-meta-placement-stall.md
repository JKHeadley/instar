<!-- bump: patch -->

## What Changed

The revert detector awaits its git reads instead of blocking the server, the account-meta journal is written only when an account's details change, and the creation-placement snapshot skips its re-read when the journal is unchanged.

## What to Tell Your User

Echo should stay responsive after updates and restarts, and one of its sync logs stops growing without need. You do not need to do anything.
