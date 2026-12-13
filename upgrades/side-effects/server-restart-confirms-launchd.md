# Side-Effects Review — `instar server restart` confirms the launchd job runs

**Version / slug:** `server-restart-confirms-launchd`
**Date:** `2026-12-11`
**Author:** `Echo (Safe Build Updates session)`
**Change class:** correction — corrects: observed: on 11 Dec 2026 the Mac mini restart at 20:44:32 printed success while launchd held ai.instar.echo loaded but not running (runs = 0) for about 8 minutes until a manual kickstart; it recurred after the 21:09:16 restart — surface: instar server restart on macOS confirms the launchd job is running before printing success
**Second-pass reviewer:** `independent reviewer subagent (see below)`

## Summary of the change

`src/commands/launchdRestart.ts` (new): small helpers over an injectable `launchctl` runner: `launchdJobLoaded` (print succeeds), `launchdJobPid` (pid only when the job's own top-level state is running), `waitForBootoutComplete` (bounded poll until the job is unloaded) and `confirmLaunchdRunning` (bounded poll for a pid; if none, one plain `kickstart` with no -k, then poll again).
`src/commands/server.ts` `restartServer()`, macOS branch only: the fixed 1 s sleep after `bootout` becomes a wait of up to 30 s for the bootout to finish; after a successful `bootstrap` (or the existing `kickstart -k` fallback) the job is confirmed running within 15 s, with one plain kickstart if needed; success is printed only with a pid. When the job still does not run, or launchd refuses both calls, it prints so and sets exit code 1. The Linux and no-autostart branches are unchanged.

## Decision-point inventory

- After bootout: before, always continue after 1 s; now continue as soon as the job is unloaded, at most 30 s (continues with a yellow note at the deadline: same as before, never stops the restart).
- After bootstrap: before, always "Server restarted"; now "restarted" only with a running pid; else one plain kickstart; else a red failure and exit code 1.

## 1. Over-block

None. No restart that worked before is refused: a running job is confirmed on the first read. The only new failure exit is for a job that is not running after a kickstart, which was a silent outage before.

## 2. Under-block

A server whose lifeline starts and then crashes after the confirmation window is still reported as restarted; health of the server itself is not checked (the lifeline and the watchdog own that). The check proves launchd started the job, which is the defect seen.

## 3. Level-of-abstraction fit

The defect is in the CLI's own launchd sequence, so the fix sits there. The helpers are separate and take the runner as a parameter so the sequence can be tested without launchd.

## 4. Signal vs authority compliance

No new authority. The plain kickstart starts the agent's own job, which the command was already asked to restart; it never kills (no -k) and only runs when the job has no pid.

## 5. Interactions

- The install console's 60 s kick guard (outside the repo) does the same start for installs; with this fix it should find the job already running. The two do not conflict: kickstart of a running job without -k does nothing.
- The Always-available (daemon) branch exits before this code, unchanged.
- The restart takes up to about 30 s longer in the worst case (bootout wait), and up to 30 s more when the job needs the kickstart. A normal restart takes about the same time as before.

## 6. External surfaces

CLI output text of `instar server restart` on macOS: success now names the pid, and the new failure lines. The exit code is 1 on failure (was 0), so a script that runs `instar server restart` now sees a failure where before it met a silent outage. That is intended. No config, route or file format.

## 7. Rollback cost

Revert the two source files; no state to migrate.

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context, did not write the change), 2026-12-11 21:15 PT: CONCUR. It checked that the fix covers the observed loaded-but-not-running state, whatever the cause: after the bootstrap it confirms a running pid and otherwise runs one plain kickstart, the same step as the manual fix. It also checked that the parser matches only the job's own one-tab lines, that there is no double start (no -k, and only when no pid is seen), that every loop is bounded, that a healthy restart is confirmed on its first read, and that only the darwin block changed. Nits taken: a test for a job already unloaded, and the exit-code change for scripts named under External surfaces. Nit left: the bootstrap-fails then `kickstart -k` path and the two exit-code lines are covered only by the source-text test, not run. That path is unchanged from before, apart from the added confirmation.
