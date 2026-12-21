<!-- bump: patch -->

## What Changed

After a successful update, the updater removes the cached downloads of instar releases older than the two installed ones. npm keeps every package it downloads, about 47 MB per instar release, and nothing removed them, so a machine that installs every release slowly filled its disk. The removal uses npm's own command for one exact entry at a time. The running release, the rollback release, every other package and the rest of the cache stay as they are. It is skipped while any agent on the machine may be installing something or writing to the cache, is limited to about a minute, and can never fail the update. The existing disk cleanup shares one part of this: it now also recognises an npm install whose flags come before the command, and waits for it.

## What to Tell Your User

Nothing to do. Updating me no longer leaves old copies of my own downloads behind on your disk.

## Summary of New Capabilities

None; a fix to the update step.

## Evidence

tests/unit/npmCacheOldReleases.test.ts: only releases older than both installed ones are named, also after a downgrade; the package index, scoped or similarly named packages, other packages, pre-releases and other registries are never named; an unreadable installed version protects everything; each entry is removed by its own command; nothing is removed during an npm install of any age, with its flags first or last, while the cache is being written, or when either cannot be read; the check runs again before every removal; a failure or the time limit ends it quietly. tests/unit/UpdateChecker.test.ts: a real update run removes exactly the one older release, after the new version is in place, and the update still succeeds when that removal fails.
