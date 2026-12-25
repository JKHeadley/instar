# One odd notice no longer stops the tidying

## What Changed

One notice with an oddly saved origin stopped the hourly tidying of the whole attention list. It is now treated like a notice without an origin, and the others are tidied.

## What to Tell Your User

Nothing to do. Finished and double notices disappear from the list again within an hour.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One agent reported it 16 times, four of them in one digest. The pass runs once an hour, so every hour was lost while such a notice was there. The test puts an odd notice and a finished one into the saved list and lets the pass run. The finished one is closed, the odd one stays open and unchanged.
