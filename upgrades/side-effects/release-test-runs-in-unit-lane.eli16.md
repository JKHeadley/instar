# The Release Test Runs Again

**Change class:** correction — corrects: observed: the test of the signed release candidate fails 2 of 9 cases on main and no lane runs it, so nobody saw it — surface: that test runs in the unit lane and its two outdated expectations describe the workflow as it is

## What this is

A test checks the rules for publishing a signed trial version: who may start it, which file is published, and where the secret key may be used.

## What was wrong

Nothing ever ran this test. It had been failing for days and nobody saw it.

## What changes

The test moves to a place where every full run includes it. Two of its expectations were out of date and now describe the process as it is.

## How to undo it

Revert the change. Publishing itself is not touched.

## Seen before

- **Searched:** the history of the test and of publish.yml, and every mention of tests/release
- **Found:** 2026-12-02, #4207, which added the test outside every lane; 2026-12-09, commit 0b0221b709 (Train 2: four ready fixes (messaging delivery checks, Momentum owner-wait cards #4132, signed candidate on landing) (#4458)), which changed the concurrency group; 2026-12-11, commit 3965f5b90c (ci(publish): retry the candidate publish on outside-service errors; a retry refused as an exact duplicate counts as published (#4576)), which added the retry
- **Differs:** those changes were intended and did not touch the test; nothing told their authors that it had gone stale

## What to decide

No action is needed from the owner.
