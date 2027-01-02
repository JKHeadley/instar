- **Harm:** When a project had open items on its done list and its last recorded evidence was older than the stalled threshold, the Work page showed it as "Stalled since …" even while the project's own session had worked within the last day. A person looking at the page saw active work listed as stalled.
- **Smallest change:** Before settleState marks a project stalled from old evidence, it now checks when the project's own session last worked. If that time is within the last day and not in the future, it skips the stalled branch and lets the existing moving-or-quiet check show the row as "Moving".
- **Left out on purpose:** Moving says that work is happening, not that something is finished. A work time in the future still reads as moving whenever the moving-or-quiet check decides the row (for example inside the stalled threshold, when no done item is open, or for an untracked project). A stall that a check itself judged, a pause from the owner or the project's record, a row waiting on you, an unreadable check, and an overdue check all keep their existing state. Nothing in the Chief of Staff's own checks, verdicts, restarts, or messages changes.

# Side-Effects Review — Group: the Work page no longer calls a project stalled while its session is working

**Version / slug:** `group-working-session-not-stalled`

**Change class:** correction — corrects: observed: tracked projects on the Work page read as stalled from old evidence while their own sessions had worked within the last day — surface: src/server/workProjectsRoutes.ts (settleState)

## Summary of the change

In settleState, check the project session's last work time before returning a stalled state from old evidence. When the session worked within the last 24 hours (and not in the future), fall through to movingOrQuiet so the row reads "Moving".

## Composition

The single member is upgrades/side-effects/working-session-not-stalled.md, with its plain record upgrades/side-effects/working-session-not-stalled.eli16.md and its release fragment upgrades/next/working-session-not-stalled.md.

## Decision-point inventory

Session work counts when 0 <= now - workedAt < 24 hours. Work at or before 24 hours ago, in the future, NaN, or null does not prevent an old-evidence stall. A check-judged stall, an owner pause, a recorded pause in the registry, waiting-on-user, an unreadable check, and an overdue check all keep their existing state.

## 1. Over-block

None. No action, check, or transition is blocked.

## 2. Under-block

Active session work keeps a row reading "Moving" for up to a day even when the done list has not moved; Moving says that work is happening, not that something is finished. A work time in the future still reads as moving whenever movingOrQuiet decides the row.

## 3. Level-of-abstraction fit

Simplest sound route: Handled directly in settleState in src/server/workProjectsRoutes.ts right before the old-evidence stalled return, reusing the existing workedAt callback and 24-hour MOVING_MS window already used by movingOrQuiet.

## Framework generality

Server-side row composition in workProjectsRoutes.ts; identical for every agent framework.

## 4. Signal and authority

Display only. The change decides no check, verdict, restart, pause, or owner action. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model decision is added or changed. The server evaluates the session work timestamp deterministically inside settleState.

## 5. Interactions

Stands on S2806 in the same file without altering parked or stopped-retrying rows. A recorded pause in composeProjects still overrides a settled Moving row because settleState does not mark it active and recentWork excludes workedAt for paused rows. Rows that change from stalled to moving sort with other moving rows under STATE_ORDER.

## 6. External surfaces

No new route, setting, store, button, or wording. An existing Work page row shows "Moving" instead of "Stalled since …" while its session worked within the last day.

## 6b. Operator-surface quality

No dashboard or app screen file changes. The server route changes which existing state label an active project row receives on the Work page.

1. **Leads with its primary action:** unchanged; no button or control is added or moved.
2. **Raw internals as primary content:** none; the row shows only the existing plain "Moving" label.
3. **Destructive actions de-emphasized:** unchanged; no destructive action is added.
4. **Plain language at phone width:** unchanged; uses the existing short "Moving" state label.

**Agent proposes, operator approves:** unchanged. This only adjusts the display state of a row and grants no permission or action.

## 6c. Delight the user

An owner checking the Work page is no longer told that a project is stalled when its session was working within the last day, while still seeing real stalls judged by checks, pauses, and items waiting on them.

- Screenshots: no visible change in layout or parts; the change alters only which existing state label ("Moving" instead of "Stalled since …") a project row carries.

## 7. Multi-machine posture

The server reads the session work recorded on the machine answering the Work page request. If another machine serves the session and this machine has no work time for it, workedAt is null and the row falls back to check evidence and messages as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A project whose own session worked within the last day is no longer shown as stalled solely from older evidence when no check judged it stalled. Without this change, the two planned cases fail on their assertions: the unit case checking that a project is not called stalled from old evidence while its session is at work, and the live server case checking that the Work projects read is alive for the owner and honest about each source while showing an actively working project as Moving.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Pure read-time check inside settleState. Starts no background task, timer, or loop.

## Evidence pointers

tests/unit/work-projects-quiet-stalled.test.ts and tests/e2e/work-projects-alive.test.ts. Without this change, the two planned cases fail on their assertions: the unit case checking that a project is not called stalled from old evidence while its session is at work, and the live server case checking that the Work projects read is alive for the owner and honest about each source while showing an actively working project as Moving.

## Seen before

- **Searched:** settleState, movingOrQuiet, and composeProjects in src/server/workProjectsRoutes.ts, and docs/specs/project-state-quiet-stalled.eli16.md.
- **Found:** movingOrQuiet already treated session work within 24 hours as Moving for quiet rows, and the base change S2806 already checked workedAt with a future-time guard for parked rows.
- **Difference:** settleState checked the old-evidence stalled threshold before calling movingOrQuiet and ignored workedAt there. This change adds the same session-work guard before returning stalled from old evidence.

## Constitution check

One completed run on 1 January 2027, 113 standards, two possible points, answered here. Nothing was changed for them.

- **Does a work time in the future prove work?** Not in the new check: it accepts only a time within the last day that is not in the future. The older moving-or-quiet check still accepts one; that is today's behaviour, unchanged, and the papers name it as a limit.
- **Is one day a rigid limit?** It is the limit the page already uses for its word "Moving". The change can only take away a wrong "Stalled" that was worked out from old evidence. A project last worked on 25 hours ago reads exactly as it does today, and a stall that a check judged keeps its place.

## Second-pass review

**Reviewer:** Project Momentum, another session than the builder.

**Verdict:** PASS on the code on 1 January 2027 (message c5213840). Jobs and Projects read the meaning too and gave their PASS (message 78821049).

1. Project Momentum ran the changed function of both versions apart from the suite: with evidence 48 hours old, work now or one millisecond inside the last day takes the worked-out stall away. Work exactly a day old, older work and a time in the future leave it.
2. A stall a check judged, a pause, a question and an unreadable check keep their place, and each has its case.
3. Named by Project Momentum and left as it is today: with evidence just under 48 hours old, the older check still calls a future work time moving.
4. Afterwards only the order of steps in one lifecycle test changed. The source is the one both read.
5. Neither reviewer ran the full suites.
