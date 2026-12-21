# Side-Effects Review — POST /updates/apply checks once when nothing is pending

**Version / slug:** `group-updates-apply-fresh-check`
**Date:** `2026-12-15`, rebuilt on current main `2026-12-21`
**Author:** `echo`
**Change class:** correction — corrects: observed: for about 20 minutes after release 1.3.2216 was published, POST /updates/apply answered 200 and installed nothing, while GET /updates already showed the new version — surface: asking the agent to update right after a release now installs it, or says plainly why nothing was installed

## Summary of the change

Tier 1, 2 files changed plus 1 new test file (about 45 lines of source, 95 of test). Effort: one design pass, no spec review rounds.

`AutoUpdater.applyPendingUpdate()` (called by POST /updates/apply and by the coalescing timer) acted only on `pendingUpdate`, which only the polling `tick()` sets. Between a publish and the next tick, nothing was pending: the call logged "No pending update to apply", returned nothing, and the route answered 200 with the status. That looked like success and did nothing. GET /updates runs its own fresh check, so it already showed the new version, which made the silence more misleading.

Now, when nothing is pending (and the existing restart-deferral override branch did not apply), the call runs one `updateChecker.check()` itself:
- a newer version that is not the one already applied (the same loop-breaker rule as `tick()`) becomes `pendingUpdate` and is applied through the unchanged path;
- a version recorded as applied whose shadow install on disk holds another version (tick()'s STRAND, whose notice names this call as the recovery) is re-applied, not reported as awaiting a restart;
- otherwise nothing is installed, and the new status field `lastApplyOutcome` says why: `up-to-date`, `already-installed-awaiting-restart` (with the deferral reason when one is active) or `check-failed` (with the error text).

An install that begins records `lastApplyOutcome` = `started` with its version. The route is unchanged; it already returns `getStatus()`, which now carries the field.

## Decision-point inventory

- `applyPendingUpdate` no-pending branch — modified: it now checks once instead of returning. It makes no new allow/block decision; it reuses `tick()`'s existing rule (do not re-apply `lastAppliedVersion`).

## 1. Over-block

No issue identified. Nothing is refused that was allowed before; the change only turns a silent no-op into a check, plus an apply when a newer release exists.

## 2. Under-block

- A release that npm's registry has not yet propagated to the checking machine still reads as up-to-date. The answer now says `up-to-date` with the version it saw, so the caller can tell.
- The timer path (coalescing) never reaches this branch with nothing pending, so its behaviour is unchanged.

## 3. Level-of-abstraction fit

Right layer. The fix sits where the stale state is read (the AutoUpdater), not in the route, so the route's AutoUpdater path and any other caller get the same behaviour. It reuses `UpdateChecker.check()` and the existing loop-breaker rule rather than adding a parallel check.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md. This adds no blocking authority. The only decision (skip an already-applied version) is the existing loop-breaker, applied identically. `lastApplyOutcome` is a reported signal.

## 4b. Judgment-point check

No new heuristic at a competing-signals point; not applicable.

## 5. Interactions

- `isApplying` guard runs first, unchanged: an overlapping call still returns without checking.
- The check awaits the network, so `isApplying` is read again after it (found by the non-author review): a timed apply that started during the check is never run a second time into the same shadow install. Covered by a test.
- The restart-deferral override (`bypassHolds` with an active deferral) runs before the new check, unchanged.
- The pairing-policy refusal (`policyRefusalSkip`) still runs on the version found by the fresh check, exactly as for a tick-found version.
- `lastCheck` is updated by the fresh check, as `tick()` does; `lastError` is not touched.
- No double check: when `pendingUpdate` is set, no check runs (covered by a test).

## 6. External surfaces

- One extra npm registry read per manual apply call with nothing pending (the same read GET /updates already makes).
- `getStatus()` (GET /updates/status, the POST /updates/apply body) gains `lastApplyOutcome`. Additive; existing fields unchanged.
- The user-visible result: "update now" right after a release installs it.

## 7. Multi-machine posture

Machine-local by design: each machine runs its own installed build and its own AutoUpdater; whether this machine needs the release is a machine-specific truth. `lastApplyOutcome` is in-memory, per machine, reported on that machine's own status; the first verdict is this machine's. No notices, no durable state, no URLs.

## 8. Rollback cost

Pure code change: revert and ship a patch. No persistent state (the new field is in memory only), no migration, no user-visible regression during a rollback.

## Seen before

- **Searched:** the history of src/core/AutoUpdater.ts for update-now, pending-update and stranded-install fixes.
- **Found:** #3519 (2026-11-21) made turning automatic updates off cancel an update already queued. #4102 (2026-11-29) let a test machine repair itself back into the test line.
- **Differs:** neither covers an update-now request made when nothing is queued yet. That request still returned without looking.

## Second-pass review

**Reviewer:** Small Failures (non-author)

**Independent read of the artifact: concur**

The first read held on two points, and both are fixed: the race opened by waiting for the registry (the install guard is read again after the check), and a stranded install reported as awaiting a restart (it is now applied again). The reviewer then concurred. Since that read only three comments changed, to remove names. No statement changed.

## Conclusion

Small, additive correction. The silent no-op becomes either the install the caller asked for or a plain reason. Clear to ship after its focused screen and the full run.

## Evidence pointers

- Tests: tests/unit/AutoUpdater-apply-fresh-check.test.ts (newer release found and installed; up-to-date; already applied and awaiting restart; failed check; tick-found update applied without a second check).

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable.
