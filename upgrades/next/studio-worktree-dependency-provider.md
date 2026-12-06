<!-- bump: patch -->

## What Changed

An opted-in Mac can provision fresh Instar worktrees from a local, verified dependency seed. Each new checkout gets a private copy that shares disk blocks with the seed until written. The checkout still passes the usual native dependency and Git hook checks before it is ready.

The setting starts disabled. Existing checkouts are unaffected.

## What to Tell Your User

Nothing changes unless the agent's own worktree setting is switched on. When it is, new working copies of Instar share disk space with a verified dependency set instead of each holding a full copy, and each one still runs the same readiness checks before use.

## Summary of New Capabilities

- A disabled-by-default worktree setting that gives each new checkout a private, copy-on-write copy of a verified local dependency set.

## Evidence

A disposable APFS volume reported 6,397,952 additional bytes for the verified clone, while file-based checkout accounting reported 767,713,280 bytes. Native readiness and the real Git integration fixture passed.
