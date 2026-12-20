# A failed GitHub read no longer looks like a missing line

<!-- bump: patch -->

## What Changed

The merge step's rule-book check reads GitHub again after 5 and 10 seconds. A read that still fails ends as `error:counterpart-unreadable` and not as `refused:constitution-counterpart`, and the server keeps the passed result for its existing hand-off retry. The rule itself does not change.

## What to Tell Your User

Nothing changes that you will see. A tested change is merged sooner when GitHub is slow for a moment.

## Summary of New Capabilities

None. The merge step behaves as before, except after a failed read.

## Evidence

On 2026-12-20 #4840 passed its full run at 02:59:38. The merge step could not read GitHub (network timeout after 10.8 s) and reported `refused:constitution-counterpart`, the code for a missing line in the description. The change touches no rule book and owed no line. That refusal set the next look at least 15 minutes later.
