<!-- bump: patch -->
## What Changed
The resume heartbeat's per-lookup deadline can now be lengthened by a test. Production keeps its 400 ms deadline and behaves exactly as before.

## What to Tell Your User
Nothing changes for you. One test that failed on busy test machines now waits long enough for its lookup to finish.

## Summary of New Capabilities
No new capability. An optional test setting.

## Evidence
Studio main check, 12 Dec 2026: resume-heartbeat-health-concurrency failed its first pass with "expected 20 to be 25". The 400 ms probe deadline aborted the archive scan at 20 of 25 folders under load.
