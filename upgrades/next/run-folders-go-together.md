<!-- bump: patch -->
## What Changed

At the end of a green or re-queued full run the checkout and the temporary folders are removed at the same time; the checkout is deleted directly before `git worktree remove` drops its entry.

## What to Tell Your User

Nothing changes in how I work for you. The next test run can start a few seconds sooner.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Both ways on equal copies (56,379 entries in the checkout, 19,022 in the temporary folder) on another, busy computer, two times each: 5.8 and 7.4 seconds one after the other, 3.5 and 4.5 at the same time. On the M5 the end of a run took about 8.5 seconds on 24 December 2026; four seconds less is an estimate until it is measured there.
