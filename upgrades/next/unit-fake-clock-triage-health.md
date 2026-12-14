<!-- bump: patch -->
<!-- internal-only -->
## What Changed
Two unit test files, TriageOrchestrator and HealthChecker, now advance a fake clock instead of sleeping through real waits. This takes about 8 seconds off each unit run, and the tests now check both sides of the timing boundaries they cover. HealthChecker's entry in the fixed-wait baseline is removed.

## Evidence
On the Mini, Turns' focused test-only screen (receipt testonly-20261214/r) passed 12 of 12 for HealthChecker in 0.2 s and 69 of 69 for TriageOrchestrator in 0.0 s. Scaling's list had measured TriageOrchestrator at about 8.1 s with the real waits.
