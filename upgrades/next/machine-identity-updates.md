# More consistent machine identity updates

## What Changed

Ordinary updates to a machine's stored identity records are now numbered. An interrupted update resumes when its records agree. Otherwise further updates can stop until the store has been repaired. If an update was made but its completion could not be confirmed, the result says so. At startup the log carries the warning.

## What to Tell Your User

Updates to a computer's identity are handled more consistently. No routine action is needed. If a warning says a change was committed, do not repeat it. Check storage before continuing.

## Summary of New Capabilities

None. A write that cannot be placed in order is refused with a named reason.

## Evidence

Unit tests cover the order of updates, interrupted updates, unavailable storage and reading the stored history. The change has not been run on a live agent.
