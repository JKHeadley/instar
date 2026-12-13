<!-- bump: patch -->
## What Changed
Tests only. The slowest integration test file, graph-owner-member-loss-execution, ran 17 cases one after another in one file (226.6 s in the 11 Dec main check), so however the test line divides the integration lane, one part had to carry that whole file. Its cases are now split across two files with no change to any case: the first eight stay, and the nine resume and revocation cases move to graph-owner-member-loss-execution-resume.test.ts. The test line can now place the halves in different parts.

## What to Tell Your User
Nothing changes for you. Full test runs can finish a little sooner, so changes reach you sooner.

## Summary of New Capabilities
None.

## Evidence
Studio main check, 11 Dec 2026 14:43 PT run log (lane-file-timings): graph-owner-member-loss-execution.test.ts 226.6 s, the slowest integration file. All 17 case names and their 120 s timeouts are unchanged; 8 + 9 = 17.
