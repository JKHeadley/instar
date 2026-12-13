<!-- bump: patch -->
## What Changed
When a test file fails in a verify run but every test in it passed, the run's record now says why when the test runner knows: a setup or cleanup step that failed inside a group, or an unexpected error raised while the file ran. If neither was seen, the record says that both were checked and nothing was found. Three tests whose occasional failures had no known cause now say, when they fail, what state they found at that moment.

## What to Tell Your User
Nothing changes for you. When an update is held by a test failure that nobody could explain, the record now carries the clue needed to fix it.

## Summary of New Capabilities
Verify records name the cause of a failed test file whose tests all passed, when the runner reported one.

## Evidence
On 12 Dec 2026, two Studio main checks recorded "file-level failure (status failed, no message from the reporter): 7 passed" for feedback-execute-lifecycle and job-launch-lifecycle, with no cause. Three other first-pass failures that day (native-capture-receiver "archive is empty", phase4 coordination 'triggered' instead of 'skipped', branch-manager ENOENT mid-copy) had only inferred causes.
