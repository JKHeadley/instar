<!-- bump: patch -->

## What Changed

The feedback executor's release lookup (`git ls-remote`, a network call) and its dependency-cache file reads no longer block the server while they run.

## What to Tell Your User

Echo should stay responsive while it follows up on merged fixes. You do not need to do anything.
