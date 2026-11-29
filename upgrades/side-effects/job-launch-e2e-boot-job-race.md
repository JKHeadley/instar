# Side effects: job-launch-lifecycle e2e no longer races the throwaway agent's boot jobs

## What changed

`tests/e2e/job-launch-lifecycle.test.ts` only (test-only change; no runtime code).

1. The mock `claude` binary exits at once, without logging, when `INSTAR_JOB_SLUG` names a job that is not under test (the throwaway agent's built-in jobs: the boot-time health check, commitment detection and the like). Version probes and the two jobs under test behave exactly as before.
2. The trigger test accepts `queued` as well as `triggered`, and then waits up to 90 s (15 s when triggered) for the run row. Its per-test timeout goes from 30 s to 110 s.

## Why

Three tests in this file failed together on PR #4106 (M5, 2026-11-29 02:56 PST) and on another PR on 2026-11-27. Throughput's Post-Mortem read of the kept record: the trigger answered `queued` instead of `triggered` because two built-in jobs were launching at that moment, filling `maxParallelJobs: 2`. The mock kept every launched session alive for 120 s, so a built-in job held a slot for two minutes. The trigger test then failed, and so did the two later tests that read its row.

`JobScheduler.triggerJob` returns `queued` exactly when job sessions plus in-flight spawns reach `maxParallelJobs`. With the mock ending built-in jobs at once, the session monitor (`SessionManager.startMonitoring`, 5 s tick, sessions younger than 15 s skipped) sees each dead session, fires `sessionComplete`, and the server calls `scheduler.processQueue()`, which admits one job per pass in priority order. A slot frees in about 15-20 s, and a built-in job queued ahead of the test job costs one more pass, hence the 90 s budget. Built-in jobs that exit at once may be booked as failed runs with backoff retries; that is log noise inside a throwaway agent and does not touch the jobs under test.

## Review

1. Over-block: none; the test now accepts one more correct scheduler answer.
2. Under-block: the test still requires a run row with the launch record, the single `--effort low` argv and the cliVersion patch, so the feature under test is checked as strictly as before. A scheduler that queued forever would still fail (no row within 90 s). The memory-gate guard test still answers `skipped`, because `canRunJob` runs before the capacity check.
3. Level of abstraction: the race is in the test fixture (a fresh throwaway agent boots its built-in jobs), so the fix is in the fixture, not in the scheduler.
4. Signal vs authority: not applicable (no decision point in runtime code).
5. Interactions: the argv log now holds only the jobs under test, which makes the "exactly one `--effort`" assertion stricter in the right direction.
6. External surfaces: none.
7. Multi-machine posture: not applicable (test-only).
8. Rollback: revert the commit.
