# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

A scheduled job can now set `advisorModel` (`opus`, `sonnet`, `haiku` or `fable`) in its manifest. Claude Code runs of that job get `--advisor <model>`, so the job's model can consult a stronger advisor model while it works. On any other framework, including a run that falls back to Codex, nothing is sent and the run's launch record says `not-supported`. Each run's launch record (`GET /jobs/:slug/history`) shows `requested.advisorModel` and whether it was applied or dropped. A job without the field launches exactly as before, and conversations never use it. Both job loaders refuse an unknown value by name, and an advisor set on a built-in job survives a reinstall.

## What to Tell Your User

Nothing changes unless a job is set up to use it. Your agent can now try a cheaper model with a stronger model on call for one job, and measure whether it is worth it.

## Summary of New Capabilities

- Per-job `advisorModel` manifest field, recorded in each run's launch record.
