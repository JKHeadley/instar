<!-- bump: patch -->
## What Changed
Three tests for the owned-repository registry (unit, integration and end to end) used to build their fixture repositories inside the real home folder of whoever ran them, because repository discovery always skips the system temp folders. Discovery now takes an optional list of temp roots to skip. When nothing is passed, the list is exactly the old one (the system temp folder, /tmp, /private/tmp, /var/folders, /private/var/folders), so running agents behave the same. The three tests pass an empty list and keep every fixture inside a temp folder they create and remove; cleanup runs even when a server stop fails.

## Why
A test run wrote folders into a person's real home, and the tests failed when the home folder was itself a temp folder or sat inside a checkout (a 26 November Laptop rehearsal).

## What Stays the Same
Production discovery skips the same temp, peer-copy and drill folders as before. Every test case and assertion is kept; the pure path check now uses a home shaped like a real one, and three new assertions show the test option drops only the temp folders, never peer copies or the drill.

## What to Tell Your User
Nothing needs telling. Tests no longer write into the home folder of the person running them; nothing changes in how the agent works.

## Summary of New Capabilities
No new capability.

## Evidence
Changed tests: tests/unit/owned-repo-registry.test.ts, tests/integration/owned-repo-routes.test.ts, tests/e2e/owned-repos-alive.test.ts. Not run by the author; the coordinator owns the test slots.
