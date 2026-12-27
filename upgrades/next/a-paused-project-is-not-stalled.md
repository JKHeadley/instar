# A paused project reads as paused, not as stalled

## What Changed

A project whose own record is paused reads "Paused since" and the day on the Work page, also when the Chief of Staff checks it. Before, it read "Stalled since" or "Quiet since".

## What to Tell Your User

A project that rests by plan now says so on the Work page, instead of looking stuck.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One new case in the existing test file: with a paused record, a stalled and a quiet project read "Paused since" and the day, a moving one stays "Moving"; without the record the stalled one stays "Stalled". And one existing end to end case asks the real server for a project that is quiet and paused in its own record. On the old code exactly these two cases fail.
