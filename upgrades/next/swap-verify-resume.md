<!-- bump: patch -->

## What Changed

When a session runs out of room on one subscription account, the agent moves it to another account and restarts it so the conversation carries on. That covers the usage-limit rescue, the expired-login move and a move asked for by hand. Until now the move said "moved and resumed" as soon as the new session was started, without checking that it actually came up. On 11 December a moved session's program closed itself twenty seconds after starting, without taking a turn. The move had already reported success, so nothing restarted it for 43 minutes.

A move of a Claude Code session now waits, for up to about 90 seconds, until the restarted session has stayed alive for at least 45 seconds and is either answering or waiting at its prompt. Only then does it report "moved and resumed". If the session closes or never comes up, the agent restarts it once: on the old account, carrying on the same conversation, when that account can still be used; otherwise fresh, without the old conversation, on an account that has room. It checks the restart the same way and reports what really happened: restored on the old account, started fresh, or not restarted. It never reports success in those cases. The usage-limit rescue and the move records count such a move as failed, not done. Codex and Antigravity sessions are not checked yet, because their screens look different.

## What to Tell Your User

When your agent moves a conversation to another account because one ran out of room, it now makes sure the conversation actually came back before it says so. If it did not, the agent brings it back on its own, and tells the truth about how. You should no longer find a conversation silently stopped after an account move.

## Summary of New Capabilities

An account move of a Claude Code session is reported as done only after the restarted session is shown to be alive and answering. A move whose restart fails is restored at once and reported with one of three honest outcomes.

## Evidence

Live incident on the Studio, 11 Dec 2026 00:15 PT: a manual move of echo-disk-steward answered "swapped and resumed". The resumed program wrote only bookkeeping lines, exited with code 0 after 20 seconds (reap log: process exited during startup) and stayed down for 43 minutes. Unit tests in tests/unit/swap-verify-resume.test.ts cover a session that comes up (success), one that exits during the wait while the old account is usable (restored on the old account), one whose old account is at its limit (fresh start on another account), a restart that fails (not restarted, never success), a restart that also dies, a check that cannot be read, the check itself (answering, at the prompt, the 20-second exit, never ready, liveness unreadable), and the restart path in the session refresher.
