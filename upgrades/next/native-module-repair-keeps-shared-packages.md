# The SQLite repair no longer deletes other packages

## What Changed

When the SQLite module was built for another Node version, Instar repairs it with npm. Its first attempt was always `npm install`, which also removes every package that the folder's package.json does not account for. In a folder of shared packages with no package.json, that deleted all the others. Instar now uses `npm install` only where package.json names better-sqlite3, or instar, which brings it. Anywhere else it runs `npm rebuild better-sqlite3`, which runs that package's own install script in place. The second attempt, a rebuild from source, is unchanged.

## What to Tell Your User

If Instar has to repair its database module, it now leaves the other packages in that folder alone.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-21 a test run's repair emptied a shared packages folder. Unit tests check which npm command is chosen when there is no package.json, when it names neither package, and when it names instar or better-sqlite3. They use a fake npm. The real repair has not been run with this change.
