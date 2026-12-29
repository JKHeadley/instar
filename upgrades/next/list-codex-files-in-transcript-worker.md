# Keep checks of old Codex files off the main server thread

## What Changed

Use the existing transcript worker to list each Codex folder and return the files in range with the same coverage counts.

## What to Tell Your User

Checking old Codex files should leave more time for the server to answer other requests. The way recent activity is counted stays the same.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The regression test counts date requests on the main thread for 2,000 expired files and checks the coverage total. The expected count of date requests is zero. In a separate trial with synthetic files, the earlier version used 429 to 914 milliseconds of main thread time per round. The worker version used 11 to 51 milliseconds with the same counts. The trial preceded the longer listing deadline.
