# Side-Effects Review — Disk Steward removes interrupted update candidates; repeated failed installs raise one alert (#4163 part B)

**Version / slug:** `4163b-update-leftovers`
**Date:** `2026-12-13`
**Author:** `Echo (Safe Build Updates)`
**Second-pass reviewer:** `Echo Disk Steward (non-author, named by the Chief c21f6bda): YES 17371af4 on diff 6a7e7f02 (every removal goes through SafeFsExecutor.safeRm inside the prune child's dryRun and budget; it can reach only exact-UUID pending folders; the keepCandidate case leaves shadow-install absent, so the category skips)`

**Change class:** correction — corrects: observed: #4163 (PR A, merged 2026-12-01) promised "the leftover `shadow-install.pending-*` sweep and the attention item after repeated failed applies are PR B"; the 12 Dec second-half sweep found no PR B, no code that removes old candidate folders (UpdateChecker removes a candidate only when the shadow dir exists or the policy refused), and no counter or alert for repeated failed applies — surface: `src/monitoring/diskSteward/pruneUpdateLeftovers.ts` (new), `src/monitoring/diskStewardMain.ts`, `src/monitoring/diskSteward/pruneCategories.ts`, `src/monitoring/DiskStewardPoster.ts`, `src/core/AutoUpdater.ts`

## Summary of the change

1. New Disk Steward category `update-leftovers` (`pruneUpdateLeftovers`), run in the prune child after `context-archive`, under Disk Steward's existing dry-run, budget and audit. An automatic run is a dry run while the breaker is tripped (`DiskSteward.ts`, the `dryRun` line in `cycle()`); a manual run sets its own dryRun. It removes `<agentHome>/.instar/shadow-install.pending-<uuid>` folders only when all hold: the name matches UpdateChecker's exact `randomUUID()` form (so `shadow-install.pending-sbu-*`, `shadow-install.previous` and `shadow-install` never match); the folder is a plain directory directly in the state folder (no link, realpath equal, parent equal); nothing in its top levels (`.`, `package.json`, `node_modules`, `node_modules/instar`) changed for 6 hours; no running process names a pending folder (an unreadable process list counts as busy); and the active `shadow-install` exists (checked at planning and again before each removal).
2. `PruneSeams.remove(p, operation?)`: the caller's label goes to the SafeFsExecutor audit; absent keeps the old derived-data label.
3. `DiskStewardPoster`: the category's plain label, "leftover update downloads".
4. `AutoUpdater`: `consecutiveFailedApplies`, persisted in `auto-updater.json` and shown in status. Each failed install adds one (scheduled apply, exact-version apply, and their error paths); a custody hold and a pairing-policy refusal do not count; a success resets it. At exactly the third failure in a row it raises one HIGH attention item ("Updates keep failing on this machine"), once per run of failures.

## Decision-point inventory

- `pruneUpdateLeftovers` candidate selection (new; every doubt skips).
- `noteApplyFailure` alert threshold (new; signal only).

## 1. Over-block

Nothing is blocked. The alert adds one item; it never stops an update.

## 2. Under-block

A leftover younger than 6 h, or any leftover while an update runs, waits for a later prune cycle. A leftover beside a missing active install is never removed by this category (startup recovery owns that case).

## 3. Level-of-abstraction fit

Removal lives in Disk Steward, which already owns known leftovers, uses its seams and runs off the event loop; UpdateChecker is unchanged. The failure count lives where failures are already recorded (`lastError`).

## 4. Signal vs authority compliance

The alert is a signal. The removal is authority Disk Steward already holds (`monitoring.diskSteward.prune`), widened by one narrowly named category under the same switch and dry-run.

## 4b. Judgment-point check

None: both are deterministic rules.

## 5. Interactions

- Console bookings name their folders `shadow-install.pending-sbu-<epoch>`: never matched.
- An update in flight runs `npm install … --prefix <pending folder>` for minutes: the process check and the 6 h age both exclude it.
- ServerSupervisor and the boot wrapper recover from `shadow-install.previous`, never from a pending folder; the category still refuses to run when the active install is missing.
- The prune child takes no shared lock for this category (agent-own state, like `context-archive`).

## 6. External surfaces

One new Disk Steward post label; one new attention item after three failed installs in a row.

## 7. Multi-machine posture

Per machine, per agent: each agent's prune child cleans only its own `.instar`; the count is per machine.

## 8. Rollback cost

Revert the commit. Removed leftovers were unusable partial installs; no state depends on them. A persisted `consecutiveFailedApplies` field is ignored by older code.

## Self-action
unbounded-self-action: bounded. Removal runs only inside a Disk Steward prune cycle (its interval and budget; automatic runs are dry while the breaker is tripped); the alert fires once per run of failures.

## Seen before

Searched: "shadow-install.pending", "failed applies", "update-leftovers", "consecutiveFailedApplies" (git log -S and upgrades/side-effects on the Mini lane worktree at main 60deea500; the 12 Dec second-half sweep RESULT.md; 2026-12-13).
Found: 2026-12-01, #4163 (PR A) named this sweep and alert as PR B. 2026-12-12, the second-half sweep (RESULT.md row #4163) found PR B MISSING. 2026-11-07, #2951 made Disk Steward's known-leftovers prune the place for such removals.
Differs: PR A changed when UpdateChecker removes a candidate it just made; this adds the sweep for folders a killed process left behind, and the repeated-failure alert.

## Conclusion

Ship in a group: Disk Steward read it (YES 17371af4). Unit: 12 new tests (temp folders only, never a live updates folder) and 21 neighbouring test files pass; 10 of 10 mutants caught; tsc and lint clean on the Mini.

## Evidence pointers

- Diff (Studio): `.instar/state/handoffs/safe-build-updates/4163b/4163b-r1.diff`.
- Source of the requirement: `.instar/state/handoffs/gap-fixes-go-live/second-half-sweep-20261212/RESULT.md`.

## Revision 1 (13 Dec 2026, Throughput finding)

The repeated-failure attention item put up to 500 characters of raw installer output in its description. Every other update notice keeps that text away from the operator, so this one now does too: the description says "Trying to update to <target>. The technical reason is in this machine's update status and log." `noteApplyFailure` no longer takes the failure detail, and `lastError`, the update status and the log keep it exactly as before. The unit test now asserts the item carries no failure text while `lastError` still does; reverting the description makes it fail (checked on the Mini). Counter, threshold, reset and custody handling are unchanged. Non-author read: Disk Steward, one round.
