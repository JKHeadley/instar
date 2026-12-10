---
title: Set up a hand-made work folder
---
A checkout made without `instar worktree create` (a raw `git worktree add`, a lane script, a copied folder) runs no commit or push checks until it is set up. Run `instar worktree provision <path>` on it before the first commit. It points git at the folder's hooks, records the hook Node, and checks that the folder's dependencies load under that Node. It refuses a `node_modules` that is a link to another install: remove the link (not its target) and run it again. The worktree helper script no longer makes a folder by hand when the instar command is missing; it stops and says so.
