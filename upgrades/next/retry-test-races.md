<!-- bump: patch -->
## What Changed
Two tests that failed once on a busy test machine and passed on retry are fixed: a process-group test that could read an empty process id, and a tmux test whose private tmux server shut down between tests. Test-only.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
No new capability.

## Evidence
Studio main check 370643e4, 12 Dec 2026 18:51 PT: deadlineExec.test.ts:93 ("grandchild must be dead") and codex-arm-self-destruct-real-tmux.test.ts:104 ("server exited unexpectedly") each failed their first pass and passed alone.
