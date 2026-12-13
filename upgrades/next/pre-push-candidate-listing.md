<!-- bump: patch -->
## What Changed
Before every push, the quick local test check first works out which tests a change affects. It used to read the whole test suite to do that, which took about two minutes even when only a handful of tests were affected. It now reads only the tests that the changed files actually reach, and still lets the test tool make the final choice. When it cannot be sure, it reads the whole suite as before.

## What to Tell Your User
Nothing changes for you. Pushes of small changes finish about two minutes sooner.

## Summary of New Capabilities
No new capability.

## Evidence
On 13 Dec 2026 the selection step took 120.6 and 125.9 seconds on two recent pushes, and 1.7 and 1.9 seconds with this change, choosing exactly the same tests on all five recent pushes checked.
