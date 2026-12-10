<!-- bump: patch -->

## What Changed

The scope-accretion sweep awaits its git reads instead of blocking the server, the message store reads its files without blocking, and job history builds its de-duplicated view once per change instead of on every read.

## What to Tell Your User

Echo should stay responsive when an autonomous run claims it is done, when message stats are read, and when job history is shown. You do not need to do anything.
