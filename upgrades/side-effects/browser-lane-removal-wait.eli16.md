# One Test Waits for a Folder to Be Gone

**Change class:** correction — corrects: observed: on 2026-12-20 the full run of #4887 on one machine failed tests/unit/browser-lane.test.ts at the check that the warm-up folder is gone, although that change touches no browser file; the case moves a simulated clock while the folder is removed by real disk work — surface: that one case

## What this is

Before the browser tests run, a helper starts one throwaway browser, closes it and deletes its temporary folder. One test checks that the folder is really gone at the end.

## What went wrong

That test uses pretend time, so it does not have to wait. Deleting a folder is real work and takes real time. On a busy machine the pretend time ran out first, and the test looked while the folder was still being deleted. It then failed a change that had nothing to do with browsers.

## What changes

The test now waits for the deletion itself to finish and then looks. If the folder is never deleted, the test still fails.

## How to undo it

Revert the change. The agent itself is not touched.

## Seen before

- **Searched:** the history of the test and of its helper
- **Found:** #4881 added this test on 2026-12-20
- **Differs:** no earlier change looked at this wait

## What to decide

No action is needed from the owner.
