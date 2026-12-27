# A session that ended with an error is never recorded as completed

## What Changed

A session that ended with an error is stored as failed, also when it was not a scheduled job.

## What to Tell Your User

A session that broke off with an error no longer shows as completed in the list of sessions.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Logs of endings of three of our machines since 23 August 2026: 8 Codex sessions and 58 Claude Code sessions with an error code that were not scheduled jobs.
