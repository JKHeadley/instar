<!-- bump: patch -->
# A folder whose name begins with a dot can be cleared away

## What Changed

The command guard read a named folder such as `.side-x` as "the current folder" when the same command also started another program, and refused to remove it. Names that are written out in full are now judged one by one. The folders `.git`, `.instar`, `.claude`, `.ssh` and `.config` are refused as whole folders under any path; until now this held for three of them, directly in the current folder.

## What to Tell Your User

Nothing to do. I can clear away my own left-over folders without being stopped by mistake, and the folders that hold a project's history or my own memory are protected in more places.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Three refusals between 21 and 25 December, read from the guard's own log.
