<!-- internal-only -->
# Local Verify per-file timing summaries

## What Changed
Complete successful Local Verify lanes now add a bounded top-twenty test-file duration summary to the existing run log. Failed, incomplete, and mixed-host lanes do not receive a successful summary. Each run folder also receives one non-blocking resource sample with measured CPU activity, verify-volume free space, and verifier-process memory; unsupported host swap, server memory, and session count are recorded as unknown.

## Evidence
Unit coverage was added for ranking, the twenty-file cap, failed and incomplete reports, absolute-path exclusion, and one resource sample per run. The tests were not run in this draft; the change needs a Mini screen before landing.
