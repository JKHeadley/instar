---
title: Self-Healing
description: Automatic recovery from crashes, stalls, and dropped messages.
---

Your agent recovers from problems on its own. No silent failures, no stale sessions, no unanswered messages.

## Stall Detection

If a Telegram message goes unanswered for 5+ minutes (`stallTimeoutMinutes`), it is checked for a stall. With the triage nurse enabled (`monitoring.triage.enabled`, off by default), an LLM-powered nurse activates:

1. **Diagnoses** the problem (session crashed, session stalled, session busy)
2. **Treats** it (nudge the session, interrupt, or restart)
3. **Verifies** recovery
4. **Escalates** if treatment fails

```bash
curl localhost:4040/triage/status
curl localhost:4040/triage/history
```

## Session Monitoring

Polls all active sessions every 60 seconds. Detects:

- **Dead sessions** -- Process no longer running
- **Unresponsive sessions** -- Running but not producing output
- **Idle sessions** -- No activity for too long

Coordinates automatic recovery for each case.

For Codex sessions, `PhysicalEffectLock` prevents two processes from acting on
the same terminal effect, `RecoveryActuationAuthority` scopes any future action
to one delivery, and `StageBActivationGate` plus `StageBStartupReadiness` keep
observation dark unless exact release evidence and local startup conformance
both pass. `FrameworkProcessProvenance` also prevents a pinned Codex host from
being mistaken for a wedged user command. Automatic Codex refresh/replay is
still a separate dark stage; observation never silently grants actuation.

## Promise Tracking

When the agent says "working on it" or "give me a minute," a timer starts. If no follow-up arrives within 10 minutes (default), the triage nurse (if enabled) tries to recover the session; otherwise the user may be notified.

## Orphaned Work Detection

A background build or autonomous session can die before committing its work, leaving edited files stranded in a worktree with no promise registered for them — invisible, silently lost. The `OrphanedWorkSentinel` closes that gap: it detects worktrees holding uncommitted changes whose owning session has died and settled, records each durably, and raises one calm agent-health notice. It needs nothing registered — it reads the stranded work straight off disk. Signal-only (it never deletes or mutates the work); an optional, off-by-default preservation patch can snapshot the changes non-destructively.

```bash
curl localhost:4040/orphaned-work
```

## Loud Degradation

When a fallback activates (e.g., LLM provider unavailable, file write failed), it's:

- **Logged** with full context
- **Reported** via Telegram
- **Surfaced** in the health dashboard

Never silently swallowed. All catch blocks are audited with zero silent fallbacks allowed.

## Unanswered Message Detection

When context compaction drops a user message mid-session, the agent detects the gap and re-surfaces the unanswered message. No more silent drops during long sessions.
