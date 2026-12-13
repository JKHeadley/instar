<!-- bump: patch -->

## What Changed

Script runners for scheduled jobs are now on for every agent, not only development agents. A converted built-in job runs its small shipped script instead of opening a Claude session, when nothing else holds it back. On an agent that has not changed the defaults, that means one job today: `llm-decision-grading`, which used to open a Haiku session every hour and now runs as a script that makes no model call. Every other converted job keeps its session, because it is still on the shipped `jobs.scriptRunners.disabledSlugs` list or behind the code-owned audit gates (`JobCostAuditReadiness.ts`). Those lists and gates are unchanged. The daily must-fail canaries run on any agent where a script runner is active.

`jobs.scriptRunners.enabled` now defaults to `true` in the shipped config, and the scheduler treats a missing setting as on. It is no longer on the development-only list. Setting `jobs.scriptRunners.enabled: false` still turns every runner off at the next trigger, and listing a job in `disabledSlugs` still keeps that job on its session.

## What to Tell Your User

One of your regular background checks, the hourly grading of the agent's own decisions, now runs as a small program instead of starting an AI session. It does the same work and costs nothing in subscription allowance. You don't need to do anything. If something about it looks wrong, I can switch it back to a session at once.

## Summary of New Capabilities

Script runners for converted jobs are on for every agent. With the default settings this saves about 24 Haiku sessions a day per agent, because `llm-decision-grading` runs as a script.

## Evidence

On the development agent (Echo, Studio), between 2026-12-02 and 2026-12-09: 77 must-fail canary runs with 0 failures, and 17 days of soak against a 14-day bar (maturation ladder, 2026-12-09). The job-cost report for 2026-12-02 19:43Z to 2026-12-09 19:43Z shows 1,359 health-check script runs and 101 llm-decision-grading script runs, all with 0 model calls and 0 tokens. The transcript backfill for the baseline week (2026-11-23 to 2026-11-30) found 655 health-check sessions using 43,280,760 weighted tokens. Tests: a unit case runs a fleet agent's script with no setting and rolls it back with an explicit false; the integration route test reports `script` for llm-decision-grading and `session-rollback` for health-check on a fleet config; the job-cost e2e checks the same split and the rollback switch.
