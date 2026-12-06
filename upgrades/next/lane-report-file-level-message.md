<!-- bump: patch -->
<!-- internal-only -->
## What Changed
Local Verify (the agent's own pre-merge test runs on its test machines) now always records why a test file failed, and keeps the evidence. A file that failed with no failed test and no message from the test tool used to get a blank reason. It now gets a reason built from the report: the file's status and how its tests ended. A failed run also keeps a copy of its raw test reports beside the failed checkout it already keeps. The copy is limited in size, private, and read only from regular files through a bounded reader that never waits on a pipe or device. Nothing about which runs pass or fail changes.

## Evidence
Studio main run 1680e43f (2026-12-05) failed tests/e2e/job-launch-lifecycle.test.ts with a blank recorded reason, and its raw report was already gone. M5 run 1ea5c1a4 showed the same blank shape for tests/e2e/hybrid-search-lifecycle.test.ts. New unit tests cover:
- the fallback reason and which message wins;
- the size limits, judged on the bytes actually read;
- a FIFO, a directory, a symlink and a growing file;
- the orchestrator keeping reports on a red run and none on a green one.
Focused Local Verify tests passed 242 of 242 on the Laptop with tsc clean.
