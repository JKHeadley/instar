---
title: Per-job Code Mode
---
A job can set `codeMode: on` in its manifest to run with Claude Code's experimental Code Mode, where the model writes one short script for many tool calls instead of one round trip each. Such a job runs on the interactive job lane (Code Mode never starts under `claude -p`), with its login's one-time Code Mode consent answered first, so it cannot stall at that screen. If the lane is busy, or the job falls back to another framework, it runs as usual, and the run's launch record says why: `curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/jobs/SLUG/history` (look for `codeMode` in `launch.applied` or `launch.dropped`). Off unless a job sets it. Compare a job's cost with its own earlier runs before keeping it on.
