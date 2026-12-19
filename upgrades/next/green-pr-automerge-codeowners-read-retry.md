## What Changed

The merge watcher's code-owner check reads two things from GitHub: the CODEOWNERS file and the list of files a pull request changes. A failed read of either one is now tried once more before the pull request is left waiting. Two failures still leave it waiting, as before. A CODEOWNERS answer of "not found" is accepted at once and never retried.

## What to Tell Your User

A single hiccup reading GitHub no longer holds up a change that has already passed its tests.

## Summary of New Capabilities

None. This is a correction to the existing check, with no new setting or route.

## Evidence

On 18 December #4759 passed at 21:31:54 PT. Its hand-off answered code-owners-unverifiable at 21:32:07 after one failed read, so it waited a watcher pass while a 17-minute run on another machine was spent on a base about to move.
