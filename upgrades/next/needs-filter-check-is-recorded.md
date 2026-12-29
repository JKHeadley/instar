# The check of the "Needs you" filter is recorded

## What Changed

The comparison of the "Needs you" list with and without its filter now leaves a record when it finds nothing lost. The last rollout step of the filter reads this record instead of one that nothing wrote.

## What to Tell Your User

Nothing changes in your "Needs you" list. Your agent now writes down when its own check finds that no question to you was lost, so it no longer reports a working filter as failing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: whether the daily comparison leaves its record, and whether the last step of this filter is no longer reported as failing. The cases ask the real route for the comparison and read the log it writes. A complete comparison writes exactly one record with numbers only, and a request without a visible answer writes none. No record is written while the filter is off, when one list could not be read completely, when one item is missing without a reason, or when a card that waits for the person was hidden. If the log cannot be written, the answer stays the same.
