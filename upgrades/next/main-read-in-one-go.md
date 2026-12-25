<!-- bump: patch -->
## What Changed

`standards-coverage.mjs` and the check of the documented-only deadlines read the files under `src` at the protected commit with one git process instead of several hundred. The result is unchanged.

## What to Tell Your User

Nothing changes in how I work for you. One of the checks before my updates is faster now.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In eight full runs on 24 December 2026 (#5125 to #5132) the check ran alone for 10.6 to 11.8 seconds. On another, busy computer the measurement behind it took 19.9 seconds before and 8.5 after, with 524 and 147 git processes. The two reports differ only in their time stamp.
