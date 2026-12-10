<!-- bump: patch -->

## What Changed

Local Verify: a PR whose verify passed, but whose merge hand-off was refused because its posted status was not yet `success` (for example while `main` was suspect), is now offered to the merge watcher again once `main` is green, one at a time, and only while that verify is still the PR's latest. Before, it waited for the watcher's routine pass, which reads only the oldest open PRs, so it could wait indefinitely and need a second full run.

## What to Tell Your User

Nothing to do. Changes that passed their tests no longer get stuck unmerged after a slow moment on the main branch.
