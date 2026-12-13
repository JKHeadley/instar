<!-- bump: patch -->
## What Changed
Tests only. graph-default-peers ran 12 cases one after another, each building its own pair of real peers; the three planned-ACT cases (hold, stage, retire, pin, activate, then restart) are the heaviest. Those three and their helper move unchanged to graph-native-planned-act.test.ts, with the file's setup copied unchanged, so the test line can run the halves in parallel parts.

## What to Tell Your User
Nothing changes for you. Full test runs can finish a little sooner.

## Summary of New Capabilities
None.

## Evidence
Studio full runs after 14:32 PT on 11 Dec 2026: graph-default-peers median 76 s. All 12 test lines appear once across the two files; the setup (imports, cleanup hooks, fixture, describe) is identical apart from a one-line header comment.
