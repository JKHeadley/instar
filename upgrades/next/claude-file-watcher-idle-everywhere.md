# Idle Claude sessions no longer read as busy because of their file watcher

## What Changed

Claude Code keeps a git file watcher running for the whole session. Its supervising shell looks like a running tool command. Until now, only the account-move check ignored it. Every other check of a session's processes therefore read an idle Claude session in a git folder as busy: the reaper's busy check, the recovery check, the update gate and the stand-down drain. Now every one of these checks treats the watcher as idle. Anything the watcher starts, and any changed form of its command, still counts as work.

## What to Tell Your User

Idle conversations are now recognised as idle again. Tidying up, updates and moves are no longer held back by a background file watcher that Claude Code leaves running.

## Summary of New Capabilities

None. This is a correction: checks that were silently always "busy" for these sessions now work as designed.

## Evidence

Unit tests in tests/unit/mcp-children-are-baseline.test.ts feed the exact watcher rows `ps` showed on a live machine through the shared busy check, the swap work gate and the stand-down drain. They also cover nine altered or extended forms that must still read as busy. The change has not been run on a live agent.
