<!-- bump: patch -->

## What Changed

A test for moving jobs between machines now prints how long each helper run took, and stops at 32 runs, so a slow run explains itself. No product behaviour changes.

## What to Tell Your User

Nothing changes for you. This only makes one of our tests explain its own failures.

## Summary of New Capabilities

None.

## Evidence

tests/unit/job-portable-bundle.test.ts (the full-size case prints its wall time and per-call helper times).
