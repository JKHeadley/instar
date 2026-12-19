# A Work-Board Test Turns Off What It Turned On

**Change class:** capability — ladder: not applicable: no config flag, one e2e test stops its work-board runtimes and closes their journals in teardown

## What this is

A test starts two copies of the work board's background engine, each with its own record file. It never switched them off. At the end, the test deletes its temporary folder. Once, a still-running engine wrote into the folder while it was being deleted, and the test failed for no real reason.

## What changes

At the end, the test switches both engines off and closes their record files before the folder is deleted. Its checks are the same.

## How to undo it

Revert the change.

## Seen before

- **Searched:** this test's history.
- **Found:** earlier changes to its checks.
- **Differs:** this fixes its cleanup.

## What to decide

No action is needed from the owner.
