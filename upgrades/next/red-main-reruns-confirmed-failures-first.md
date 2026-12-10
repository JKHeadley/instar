<!-- bump: patch -->

## What Changed

Local Verify: when a red `main` turns green, the pull requests whose verify failed against that red `main` are re-run first; failures whose history could not be read come after them. Before, oldest-first order could let older failures of unknown cause take the queue's spare places ahead of them.

## What to Tell Your User

Nothing to do. After a broken main branch is repaired, the changes it broke are retested first.
