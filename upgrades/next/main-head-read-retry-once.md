## What Changed

When one check of the main branch's head on GitHub fails (for example a 10-second timeout), Local Verify still treats main as unknown at once, and now asks again once five seconds later instead of waiting a full minute for the next regular check. A good answer restores main, but only if nothing newer has arrived and this machine still holds the same lease. A second failure leaves main unknown until the next regular check. Each retry is written to the Local Verify journal as main-head-read-retried, and a skipped one as main-head-read-retry-skipped with its reason.

## What to Tell Your User

A single slow answer from GitHub no longer leaves the agent unsure of main for a whole minute, so fewer changes stop just before testing or publishing.

## Summary of New Capabilities

No new setting. Two new journal events, main-head-read-retried and main-head-read-retry-skipped.
