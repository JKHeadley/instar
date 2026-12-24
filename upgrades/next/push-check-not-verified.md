<!-- bump: patch -->
## What Changed

Before a push, a small check runs the tests the change affects. When it could not list those tests in time it ran none, and the push stopped with "Tests failed". It now says "NOT VERIFIED" and that 0 tests ran. The push is still stopped.

## What to Tell Your User

When the check before a push runs out of time, I now read that nothing was checked, instead of searching for a failed test that does not exist. You do not need to do anything.

## Summary of New Capabilities

None. This is a correction of a message.

## Evidence

A new test runs the real push hook with a listing that is cut off. Without the change it reads "Tests failed after smoke runner retry" although 0 tests ran.
