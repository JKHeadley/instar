# Keep background checks running after an error

## What Changed

Catch a thrown error or rejected promise at eleven timer callbacks. Record the first failure and count repetitions. Restore the next check where a failure could lose it.

## What to Tell Your User

A failed background check can now try again without waiting for you to restart the server. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tests induce failures in scheduled work and check the following round, including a restart after a failed save and completion of an accepted report without resending it. The memory monitor must observe a fresh healthy interval after a missed sample.
