<!-- bump: patch -->
## What Changed

The self-violation-signal integration test now stops its server and waits for the server's route-start record to settle before it removes its test folder. Before, it removed the folder while that record could still be opening state/route-starts.log in the background, which can fail with "directory not empty". Test files only; the server is unchanged.

## What to Tell Your User

Nothing. This is an internal test fix.

## Summary of New Capabilities

None.

## Evidence

Not reproducible in dev: it is a timing race between a file open on a libuv worker thread and a synchronous folder removal on the main thread, so it shows only when the open lands inside the removal. Observed once in PR #4739 run 933deec0 (head 4b9b1a92 over 64311b97, 16 Dec 2026). In integration-1, the self-violation-signal "GATED: feature fully OFF" test failed with ENOTEMPTY on rmdir of the test's .instar/state folder. That test makes two requests with no explicit settle wait, and it never stopped its server. Source trace: the route-start record's constructor starts mkdir, rename and open on state/route-starts.log, and close() during that open returns at once. The ENOTEMPTY fits this writer; the run did not keep the folder, so that it was this writer alone is not proven. A new unit test shows idle() stays pending after close() until a held open settles.
