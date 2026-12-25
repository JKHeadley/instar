# An expired count no longer keeps a run from being revived

## What Changed

A run your agent works through by itself is revived again once the 24 hours of its count are over.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

How often an expired count has held a run back was not counted. The failing test shows that it can. One case takes the real queue from disk and the real reviver: one millisecond before the end the run stays down, at the end it is revived, without any new entry. A second case asks for the count at the same two moments and checks that reading writes nothing. A third takes a date that cannot be read: both sides treat it as expired. These three fail on the code of today.
