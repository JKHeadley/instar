<!-- bump: patch -->

## What Changed

Local Verify can establish a temporary baseline from two complete green checks on the same main commit when different files pass on isolation retries.

## What to Tell Your User

When a clean main check is unavailable, the verifier can establish a baseline from two full checks that pass with different, non-repeating retries. The baseline expires on restart.

## Evidence

The main verification service fixtures cover a disjoint pair, overlap, coverage changes, incomplete runs, lease changes and restart.
