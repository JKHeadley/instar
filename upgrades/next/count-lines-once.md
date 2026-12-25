<!-- bump: patch -->
## What Changed

The check `lint-no-unfunneled-tmux-literal-send.js` counts lines while it reads instead of from the start of the file for every bracket. The places it reports are unchanged.

## What to Tell Your User

Nothing changes in how I work for you. One of the checks before my updates is faster now.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In eight full runs on 24 December 2026 (#5125 to #5132) the check took about 9 seconds and finished last in its group. On another, busy computer it took about 13 seconds before and 2.8 after. Old and new gave the same result at 75,095 places in 3,447 files.
