# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The delivered-means-read check now reads Codex sessions too. Until now it could read only Claude Code transcripts, so a message delivered to a Codex session stayed "delivered" forever: one it really took in was never marked read, and one it never took in was never reported to its sender. The check now finds the Codex session's own rollout file (Codex writes one per session under `~/.codex` or a per-account `~/.codex-<name>` home, in the folder for the local day the session started) and looks for the message id there, exactly as it does in a Claude transcript. Found: read. While the session runs, only a positive read counts, because Codex writes input typed during a turn to the rollout only when the turn ends. Once the session has ended, a rollout written since delivery without the id means not read, so the usual one resend and then a not-delivered notice follow. No rollout found, or nothing written since delivery: cannot tell, which changes nothing. An ended Codex session answers from its rollout the same way (cannot tell stays cannot tell, so a restart does not bounce old messages). Other frameworks are unchanged (cannot tell).

## What to Tell Your User

When one of my Codex sessions misses a message, the sender now hears about it and it is sent again, as already happens for Claude sessions.

## Summary of New Capabilities

None; a correction to the read check.

## Evidence

On 12 Dec 2026 messages to Codex recipients stayed delivered for hours because the read check answered "cannot tell" for every Codex session. A real Codex rollout (19.7 MB, `~/.codex-followme-codex-adriana/sessions/2026/12/11/rollout-2026-12-11T23-19-13-01a2691e-...jsonl`) holds the injected message id 14ebde24-... verbatim in its user turn, with the same `"timestamp":"...Z"` fields the transcript scan already reads; the session started 07:19 UTC on 12 Dec, filed under the local day 11 Dec.
