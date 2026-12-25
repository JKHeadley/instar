# The command guard lets more plain GitHub reads pass

## What Changed

Before: beside a substitution only `pr list`, `pr view` and `pr checks` with unquoted arguments passed. After: their arguments may be quoted, and `run list`, `run view` and `api repos/...` pass too. For `api` only a filter and the page options are allowed. Without a method and without a field that call can only read. A variable may stand only inside double quotes, where it stays one word. It could name an option, but none of these reading commands has one that writes. Output may be dropped or joined. Every writing command stays refused as before, with one test for each kind.

## What to Tell Your User

I can look things up on GitHub in one step more often, without my own safety check stopping me. It still stops everything that would change something there.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One rule of the command guard refused 86 commands in 26 sessions on one computer on 2026-12-24 (UTC), and 65 the day before. It means hidden merges, but it also stops plain reads. How many of the 86 were reads is not known, because the log keeps no command text for this rule. Of two real cases of the author on that day, both were reads only. Changed test file: tests/unit/dangerous-command-guard-fail-closed.test.ts. 35 new cases, each run on both copies: seven reads pass, and 28 writes or unclear commands stay refused. One more case proves that a very long read is refused in time. On the old code 14 of 510 cases of this file fail, the ones this change is for; with the change all 2353 cases of 34 test files pass, none skipped. Four of these files are not in the list of the joined run, because it has no room for them: compaction-idle-gated-fallback-lifecycle, feedback-execute-lifecycle, session-pool-pair-activation-alive and stop-gate-replay-input-lifecycle, all in tests/e2e. How many refusals disappear is not known. It has not yet run on a live server.
