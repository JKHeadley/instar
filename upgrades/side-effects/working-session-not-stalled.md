# The Work page no longer calls a project stalled while its session is working: side effects

**Change class:** correction — corrects: observed: tracked projects on the Work page read as stalled from old evidence while their own sessions had worked within the last day — surface: src/server/workProjectsRoutes.ts (settleState)

Tier 1. Runtime file: src/server/workProjectsRoutes.ts. Test file: tests/unit/work-projects-quiet-stalled.test.ts and tests/e2e/work-projects-alive.test.ts.

- **Harm removed.** When a project had open items on its done list and its last recorded evidence was older than the stalled threshold, the Work page showed it as "Stalled since …" even while the project's own session had worked within the last day. A person looking at the page saw active work listed as stalled.
- **Smallest change.** Before settleState marks a project stalled from old evidence, it now checks when the project's own session last worked. If that time is within the last day and not in the future, it skips the stalled branch and lets the existing moving-or-quiet check show the row as "Moving".
- **Left out on purpose.** Moving says that work is happening, not that something is finished. A work time in the future still reads as moving whenever the moving-or-quiet check decides the row (for example inside the stalled threshold, when no done item is open, or for an untracked project). A stall that a check itself judged, a pause from the owner or the project's record, a row waiting on you, an unreadable check, and an overdue check all keep their existing state. Nothing in the Chief of Staff's own checks, verdicts, restarts, or messages changes.
- **Over-block and under-block.** A project whose session keeps working without advancing its evidence or closing its done items will show "Moving" instead of "Stalled since …" for up to 24 hours after that work. Moving says that work is happening, not that something is finished.
- **Failure.** If no session work time is available, or if reading it returns null, NaN, or throws, the session is not treated as at work and the existing old-evidence stalled rule applies as before.
- **Does the server wait?** No. The check reads the existing workedAt callback synchronously while composing the Work projects response.
- **Layer and authority.** Display only. The change decides no check, verdict, restart, pause, or owner action. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The server reads the session work recorded on the machine answering the Work page request. If another machine serves the session and this machine has no work time for it, workedAt is null and the row falls back to check evidence and messages as before.
- **External surfaces.** No new route, setting, store, button, or wording. An existing Work page row shows "Moving" instead of "Stalled since …" while its session worked within the last day.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: After the update, a tracked project whose evidence is older than the stalled threshold and whose own session worked within the last day shows "Moving" instead of "Stalled since …" on the Work page, while check-judged stalls, pauses, owner waits, and unreadable checks stay unchanged.

## Seen before

- **Searched:** settleState, movingOrQuiet, and composeProjects in src/server/workProjectsRoutes.ts, and docs/specs/project-state-quiet-stalled.eli16.md.
- **Found:** movingOrQuiet already treated session work within 24 hours as Moving for quiet rows, and the base change S2806 already checked workedAt with a future-time guard for parked rows.
- **Difference:** settleState checked the old-evidence stalled threshold before calling movingOrQuiet and ignored workedAt there. This change adds the same session-work guard before returning stalled from old evidence.

## Constitution check

One completed run on 1 January 2027, 113 standards, two possible points, answered here. Nothing was changed for them.

- **Does a work time in the future prove work?** Not in the new check: it accepts only a time within the last day that is not in the future. The older moving-or-quiet check still accepts one; that is today's behaviour, unchanged, and the papers name it as a limit.
- **Is one day a rigid limit?** It is the limit the page already uses for its word "Moving". The change can only take away a wrong "Stalled" that was worked out from old evidence. A project last worked on 25 hours ago reads exactly as it does today, and a stall that a check judged keeps its place.

## Framework generality

Server-side row composition in workProjectsRoutes.ts; identical for every agent framework.
