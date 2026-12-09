<!-- bump: patch -->
## What Changed
Test-only: the feedback executor's test harness now removes the /private/tmp/fb-* folder of every attempt it made when it cleans up. Production code is unchanged; it already removed its folders on success and on failure.

## What to Tell Your User
Nothing changes for you. Test runs no longer leave thousands of temporary folders on the test machines, which had been pushing their free disk space toward the point where they refuse work.

## Summary of New Capabilities
None.

## Evidence
On 8 December the Studio's /private/tmp held 2,872 fb-* folders, all under three days old (Disk Steward). Test: tests/unit/feedback-factory/execute-attempt-tmp-cleanup.test.ts.
