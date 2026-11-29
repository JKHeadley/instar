<!-- bump: patch -->

## What Changed

A test of the private browser pipe no longer fails at random on a busy test machine. Each of its tests starts a small helper process and waits for its answer, and the tests gave that answer only 2 seconds. On the Mac Studio's test line, with six test workers and the integration and end-to-end lanes running beside them, starting the helper can take longer, so the test failed on main 9ee45b12 and then failed again when it was re-run alone (29 November). The tests that wait for an answer now use the pipe's longest allowed wait (30 seconds), and the test that checks a stalled request still uses a short one, because it is meant to run out. No product code changes.

## What to Tell Your User

Nothing changes for you. A test that was failing at random on the test line now runs reliably, so other changes can merge again.

## Summary of New Capabilities

None. A test-only repair.

## Evidence

The verifier run on main 9ee45b12 failed only this file (lane-failed:unit:1); its re-runs alone passed at 22:12:00Z and failed at 22:12:03Z while the integration lanes were still running. On the idle M5, the file's four tests, each starting a helper process, take 0.5 to 0.7 seconds together, so one start running past 2 seconds under that load fits the failure. The repaired file passed 5 of 5 runs on the M5. The failure text itself was not kept by the run.
