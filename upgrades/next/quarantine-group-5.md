<!-- bump: patch -->
## What Changed
The end-to-end test of invite pairing between two agents gives its cleanup step enough time on a busy machine. The step stops up to sixteen real test agents one after another. It had the default ten seconds, and under the load of a full verification run it could run out of time and fail the whole file even though every check in it passed. That deadline now stretches with machine load, the same way other waits in the test suite already do. No product code changes, and every check in the test stays the same.

Change class: correction — corrects: the invite pairing test file failed full verification runs on a busy machine when its cleanup ran past ten seconds — surface: the test's cleanup deadline in tests/e2e/threadline/pairing-invite-production-path.test.ts

## What to Tell Your User
One of the slow tests that checks two agents can pair with an invite was sometimes failing whole verification runs for a reason that had nothing to do with pairing: its tidy-up at the end was given too little time on a busy machine. It now gets enough time, so fewer verification runs are wasted. Nothing changes in how your agent works.

## Summary of New Capabilities
No new capability.

## Evidence
Local Verify failed this file in full runs with no failed test named (run logs 909f3dbccde1e4435317a0d4c35e3e88, 127eaca8c47fe515b6754442ee2a0d8e, f28759896a240c49c256adbf997dea18), the shape a hook timeout produces, while isolation re-runs of the same file passed every time (6ee05c74ffc34fbf91aac83c3b731a4c, 6c7f5dc37b47692b3af8f7aaf4f749aa, b6dc538db31e619d194a2d13dc68f1eb). The flaky ledger recorded four re-run passes between 25 and 26 November. Not run by the author; the coordinator owns the test slots.
