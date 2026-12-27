<!-- bump: patch -->
## What Changed

The check before a push no longer searches for related tests when the push only holds workflow files, lists or shell scripts under `.github`. Such a push takes about one minute instead of more than four.

## What to Tell Your User

Nothing. This concerns only people who change Instar itself.

## Summary of New Capabilities

None. This is a correction.

None.

## Evidence

- The change: 118 of 118 cases pass in 7 files, 0 skipped.
- Damaged on purpose (the whole folder is left out): 60 of 61 cases pass, exactly 1 fail.
- Damaged on purpose (the old search is back): 60 of 61 cases pass, exactly 1 fail.
