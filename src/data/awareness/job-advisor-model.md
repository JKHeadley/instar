---
title: Per-job advisor model
---
A job can set `advisorModel` (opus, sonnet, haiku or fable) in its manifest, so a cheaper executor model can consult a stronger one while it works. Claude Code launches get `--advisor <model>`; on any other framework, including a run that falls back to Codex, the setting is recorded as not supported instead of being silently lost. It is off unless a job sets it. Each run's launch record shows whether it was sent: `curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/jobs/SLUG/history` (look for `advisorModel` in `launch.applied` or `launch.dropped`). Measure a change against the job's own earlier runs before keeping it, since the advisor reads the whole conversation and adds its own tokens.
