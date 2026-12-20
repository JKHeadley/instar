# A Test Runs on the Older Node Version Again

**Change class:** correction — corrects: observed: one test on main failed in GitHub's Node 20 jobs because it calls a function that Node 20 does not have, while the package supports Node 20 — surface: the test makes its four promises with a small local helper

## What this is

Our package promises to work on Node 20 and newer. GitHub runs the tests on both Node 20 and Node 22.

## What went wrong

A test added on 20 December uses a function that only the newer version has. On Node 20 that test stops with an error, so two of GitHub's jobs for main went red. The product itself does not use the function.

## What changes

The test gets a small helper of its own that does the same thing on both versions. What it checks stays the same.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the test's history, `withResolvers` in src, tests and scripts on main, and the two failed job logs
- **Found:** 2026-12-20 #4850 (added the test with these calls)
- **Differs:** this is the first change to the test since it was added

## What to decide

No action is needed from the owner.
