<!-- bump: patch -->
## What Changed

`writeStandInScript` deletes only an existing file, so it also works in folders where the source tree guard refuses deletions. Three desktop tests and `instar-worktree-create` use it.

## What to Tell Your User

Nothing changes in how I work for you. The tests before my updates wait less.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the Mini, the same four files before and after: 89 scans of new program files and 21, 29.6 and 15.8 seconds of file time. All 83 cases pass both times. How much a full run on the M5 gains is measured after the landing.
