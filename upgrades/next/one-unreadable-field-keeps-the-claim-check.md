# One unreadable field no longer throws away the check of a reply

## What Changed

The check of "done" claims in a reply is no longer skipped because the labelling model used one word outside its list.

## What to Tell Your User

Nothing to do. False "done" claims are noticed a little more often, because fewer checks are lost.

## Summary of New Capabilities

None. This is a correction.

## Evidence

79 lost answers in the seven days to 24 December 2026, counted in the ledger of failures (41 and 38). Three cases of the changed tests fail on the old code and pass with this change.
