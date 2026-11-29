# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

A scheduled job can now set `codeMode: on` to run with Claude Code's experimental Code Mode. Code Mode starts only in an interactive session and only from the launch environment, so such a job runs on the interactive job lane with `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1`. Before launch, its login's one-time Code Mode consent is pre-answered, so the session never waits at that screen. When the interactive lane is at capacity or the machine is under memory pressure, the job runs headless as before. Each run's launch record (`GET /jobs/:slug/history`) shows whether Code Mode was applied, or why not: `headless-lane`, `not-supported` or `invalid`. Jobs without the field, and all conversations, are unchanged.

## What to Tell Your User

Nothing changes unless a job is set up to use it. Your agent can now try Claude Code's cheaper Code Mode on one of its own scheduled jobs and measure the difference.

## Summary of New Capabilities

- Per-job `codeMode` manifest field, recorded in each run's launch record.
