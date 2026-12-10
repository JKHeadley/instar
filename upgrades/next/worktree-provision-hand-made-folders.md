<!-- bump: patch -->

## What Changed

Work folders made by hand (a raw `git worktree add`, a lane script, a copied folder) kept committing with no checks. Ten dated cases from 13 June to 9 December: the hooks were missing, or the hook files were copied in but git was never told to use them. A new command, `instar worktree provision <path>`, gives such a folder the same setup `instar worktree create` gives: git is pointed at the folder's hooks, the hook Node is recorded, and the folder's dependencies must load under that Node. It refuses a `node_modules` that is a link to another install. `instar worktree create` now also points git at the hooks when only the hook files were present. The worktree helper script no longer makes a hookless folder when the instar command is missing; it stops with a clear message.

## What to Tell Your User

Nothing changes for you. Work folders your agent sets up by hand now get the same safety checks as the ones it creates normally.

## Summary of New Capabilities

`instar worktree provision <path>` sets up any existing checkout of the instar repo for safe commits.

## Evidence

Unit tests: a hand-made folder with copied hook files and no hooks setting gets the setting; a correct folder is left as is; a linked `node_modules` is refused and its target untouched; a folder from another repo and a missing path are refused. Incident rows: Version Compatibility (topic 155011) work-folder list, 13 Jun to 7 Dec, plus 8 Dec 00:52 and 9 Dec 08:56 UTC (an M5 folder with no hooks).
