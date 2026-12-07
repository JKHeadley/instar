<!-- bump: patch -->
## What Changed
The test checker on each machine tries a failed test again before it calls a run red. Its newer, narrower retry only accepts one clearly named failing test. When a file failed in a way it could not name (for example a setup step that timed out), it used to give up, with no retry at all, so a single slow moment turned a whole run red. Now that kind of failure gets the older retry instead: the one file is run again on its own, and the run passes only if that file passes cleanly. Tests that are quarantined as repeat offenders still get no retry. A log line, named-flake-retry-whole-file-fallback, marks each time this happens.

## What to Tell Your User
Fewer full test runs will be thrown away because of one brief hiccup in a single test file. Nothing changes for you.

## Summary of New Capabilities
No new capability. The existing retry now covers failures it used to skip.

## Evidence
Studio main 1680e43f (2026-12-05 15:54), 549dc15c (2026-12-06 07:20) and 8ef27fa1 (2026-12-06 13:25) each failed only tests/e2e/job-launch-lifecycle.test.ts, logged named-flake-retry-refused, and passed on a whole rerun about 50 minutes later. The Studio logs hold 20 such refusals and 51 named recoveries. A unit test reproduces a file-level hook failure in named mode: before the change the run is red with no re-run; after it, one whole-file re-run clears it, and a quarantined file still stays red.
