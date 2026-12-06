<!-- bump: patch -->

## What Changed

The maturation ladder (`GET /maturation/ladder`), the list reviews read to decide what to switch on next, now tells the truth about fixes built for known gaps.

- **A blank setting reads the way the code reads it.** Every ladder entry whose switch is outside the dev-gated registry now declares what an unset value means (`unset`: `off`, `on` or `dev-gated`), taken from its code. Before, every unset switch read as live on the development agent, so features the code treats as off (for example the context-budget delta hook and backfill, attachment browsing, private job transfer, permanent agent links, Project Momentum) showed as running. A test checks each declaration against every read of its path in `src/`.
- **Silence is now a finding.** A feature switched on, or running in practice, that records nothing its ladder counts for longer than its own evidence window carries `silent` in the ladder (kind `none-in-window`, `quiet` with the last run's date, or `unknown`), with `counts.silentPastWindow`, `counts.silentInPractice` and `counts.notStartedSensitive`, and on `/maturation/board?scope=pool`. It is raised for review under its own key, `maturation-silent:<id>`, in the review topic or in the new optional `maturation.ladder.silentTopic`. The silence clock is kept in a small state file (`.instar/state/maturation-ladder-state.json`) so restarts do not reset it. `stuck-blind` now counts from that clock.
- **Twelve gap fixes have ladder rows** (the check-in reminder, codex wedge recovery, speaker-election owner liveness, owner-approved actions, the dashboard scoped token, refuse-downgrade, the remediator, token-ledger retention, agent-to-agent redelivery, skew-immune liveness, idle-kill veto backoff and interactive spawn priority).
- **A new commit check** (`scripts/lint-unladdered-code-default.mjs`, in the lint chain) refuses a new config read with an off or practice default that it can trace to the agent config when no ladder row covers it, and advises on reads it cannot trace. `// ladder: <entry id>` or `// ladder-exempt: <reason>` on or above the line accounts for a read.
- The ladder's raises now give `harmed` first claim on each pass's five slots and share the rest fairly among ready, not-started and silent features. A feature kept off by recorded preference that only code can start is no longer asked to be started.

## What to Tell Your User

Nothing to do. The feature list your agent reviews to decide what to switch on next is more accurate now: features that were shown as running but were actually off now show as off, and features that are on but have shown no sign of working for a while are now flagged for a look instead of sitting unnoticed.

## Summary of New Capabilities

- `silent` on each ladder feature and the `silentPastWindow`, `silentInPractice` and `notStartedSensitive` counts in `GET /maturation/ladder`; `silent` in `/maturation/board` ladder facts.
- Silent features raised for review under `maturation-silent:<id>`; optional `maturation.ladder.silentTopic` to route them.
- `flag.unset` on ladder entries.
- `scripts/lint-unladdered-code-default.mjs` and the shared scanner `scripts/lib/config-read-scan.mjs`.

## Evidence

Spec `docs/specs/gap-fix-ladder-truth.md`, converged in six rounds (`docs/specs/reports/gap-fix-ladder-truth-convergence.md`). Unit tests: `tests/unit/MaturationLadder.test.ts` (unset readings, the eight entries the 5 December inventory found falsely live), `tests/unit/feature-ladders-unset.test.ts` (every declaration checked against the code; 19 pinned untraceable reads), `tests/unit/MaturationLadderService.test.ts` (silence, the saved state, raising), `tests/unit/MaturationLadderState.test.ts`, `tests/unit/config-read-scan.test.ts`, `tests/unit/lint-unladdered-code-default.test.ts` (the nineteen cited read sites as fixtures). Integration: `tests/integration/maturation-ladder-route.test.ts` shows `silent` and the counts on the route. Defect 11 of the Gap Fixes process (a reminder pass that looked like practice after going live) was traced to the reminder's status timing, not the ladder, and is a separate change.
