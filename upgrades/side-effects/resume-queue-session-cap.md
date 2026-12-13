# Side-Effects Review — the resume queue reads the configured session limit

**Version / slug:** `resume-queue-session-cap`
**Date:** `2026-12-11`
**Author:** `Echo (Echo Bugs)`
**Second-pass reviewer:** fresh non-author reviewer helper of Echo Bugs, CONCUR 00:17 PT 11 Dec 2026

## Summary of the change

`sharedSessionCountOk` in `src/commands/server.ts` (the session-cap gate shared by the ResumeQueueDrainer and the AutonomousLivenessReconciler) read only the legacy top-level `maxSessions`, falling back to 10. Every other cap reader uses `sessions.maxSessions` first. On the Studio (`sessions.maxSessions: 24`, no top-level key, 17 sessions running) the drainer was blocked on every tick, so no reaped or paused conversation was revived after the 28 Nov pause lifted. The gate now reads `configuredMaxSessions(config, 10)`: `sessions.maxSessions`, then the legacy key, then 10.

## Decision-point inventory

- Resume-queue / reconciler session-cap gate: modify (reads the live key). It remains a deterministic invariant: a count below a configured number.

## 1. Over-block

None added. The gate blocks less: up to the configured cap instead of 10.

## 2. Under-block

With the cap honoured, the drainer may revive up to the configured limit (24 on the Studio) instead of stopping at 10. The spawn path, quota check, calm-ticks gate and session manager's own cap (which already reads `sessions.maxSessions`) still apply, so it cannot exceed what any other spawn may do. The three stale Studio entries will be thrown out by the drainer's existing live-session check, because their topics already have live sessions.

## 3. Level-of-abstraction fit

One small pure reader, used at the one place that read the wrong key. Other readers already do the same thing inline; they are left alone.

## 4. Signal vs authority compliance

No new authority. The gate is an existing deterministic limit.

## 5. Interactions

ResumeQueueDrainer and AutonomousLivenessReconciler share this closure by design; both now agree with SessionManager on the limit.

## 6. External surfaces

None. No route, config key or message text changes.

## 7. Multi-machine posture

Per machine by design: each machine's server reads its own config, as before.

## 8. Rollback cost

Revert one commit; the gate returns to the legacy key.

## Conclusion

Smallest change that lets the revival queue run where it was meant to. Ship.

## Second-pass review

**Reviewer:** fresh non-author reviewer helper of Echo Bugs, briefed without secrets, read-only — CONCUR, no named harm (00:17 PT Fri 11 Dec 2026). Checked: the drainer takes one candidate per tick and the quota, calm-ticks, migration and pressure gates still run first; SessionManager's own hard cap reads sessions.maxSessions; validateReality checks liveSessionForTopic before any spawn (fails safe), so the three stale entries are invalidated, not respawned; the new module imports nothing, so no cycle. Notes, none holding: the reconciler also allows respawns up to the configured cap (intended); the wiring test's slice was tightened to end at the closure's ', 10);'.

## Evidence pointers

- `tests/unit/configured-max-sessions.test.ts`: reader cases on both sides of each fallback, and the server wiring check.
