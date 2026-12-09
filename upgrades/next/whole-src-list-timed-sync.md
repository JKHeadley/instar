<!-- bump: patch -->
## What Changed
tests/whole-src-scan-tests.json now lists tests/unit/timed-sync.test.ts, which reads every file under src/. Its ratchet test failed the full run of the change that added timedSync because the new test was not listed. Development tooling only; no agent behaviour changes.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
No new capability.

## Evidence
tests/unit/whole-src-scan-tests-ratchet.test.ts passed with the line added (Turns screen, 4 of 4 runs green).
