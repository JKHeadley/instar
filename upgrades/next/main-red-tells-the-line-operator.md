<!-- bump: patch -->

## What Changed

When Local Verify finds `main` red, it sends one agent message to the session named in `monitoring.localVerify.operatorSession` (the failing file and the red head), and one when `main` is green again. The `local-verify:main-red` attention item now closes when `main` turns green, so a later red opens a new item.

## What to Tell Your User

Nothing changes for you. If your agent runs its own test line, a broken main now reaches the session that runs it within a minute instead of sitting in a quiet list.
