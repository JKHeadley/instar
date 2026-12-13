<!-- bump: patch -->
## What Changed
When copying a job from another machine fails partway and a file cannot be put back as it was, the agent's log now says which file and why, instead of nothing.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
No new capability.

## Evidence
One internal test failed twice on one test machine (5 and 13 December 2026) without saying why; it now will.
