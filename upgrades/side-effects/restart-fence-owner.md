# Side-Effects Review — an overlapping restart call cannot lift the fence a requested restart relies on

**Version / slug:** `restart-fence-owner`

**Change class:** correction — corrects: observed: on the 12 Dec 2026 Studio main check (and 13 Nov 2026) the LocalVerifyService deferred-restart test spawned 2 runs where 1 was expected; the 1 s 'restart hold ended' retry requested the restart, then the explicit gatedRestart hit the same-version cooldown and set the shared updateActivationPendingSince to null, so the next tick started a second run while the restart was pending — surface: AutoUpdater.gatedRestart fence release

## Summary of the change

- `src/core/AutoUpdater.ts`: a new field `restartRequestInFlightUntil` is set to now + 30 minutes at the two points where gatedRestart records a restart request (before its 2 s wait and commit). Every early return inside gatedRestart (same-version cooldown, dampener batch, hold deferral, window deferral, session deferral, a thrown decision) now calls `releaseActivationFence()`, which clears the fence only when no restart request is in flight. A failed commit resets the field and clears the fence, as before.
- `tests/unit/AutoUpdater-restart-holds.test.ts`, two tests:
  - The race: one call records the restart and waits, and an overlapping call hits the same-version cooldown. The fence stays set, and the restart file is written. Without the guard, this test fails at the fence assertion.
  - Never fenced forever: an owner deferred by a hold releases its own fence. After a requested restart that never comes, a later early return past 30 minutes releases it.

Harm prevented: a verify run started in the seconds before an update restart. The restart then kills it, and the run, its time and its result are lost. This happens on the install path that rung 1 counts.

## Decision points
- **Why not 'only the caller that set the fence clears it':** the apply paths (`applyUpdate`, `applyExactVersion`) set the fence before calling gatedRestart and rely on its early returns to clear it. A null-at-entry ownership test would leave those applies fenced after any deferral. The guard keys on 'a restart request is in flight' instead, which keeps every existing clear except the one that loses a race.
- **Bounded:** the in-flight window is 30 minutes, the same as the same-version cooldown. A requested restart that never happens cannot hold the fence past it; the second test covers this. The apply paths' own error clears (outside gatedRestart) are unchanged.
- **Production timing:** no new waits. Only which call may clear a field changes.

## Self-action
unbounded-self-action: closed. No new action; one release is skipped during a pending restart.

## Signal vs authority
No change: the fence already decides whether new verify runs start; this only stops the wrong caller from lifting it.

## Multi-machine posture
Per process, as before.

## Rollback cost
Revert the commit.

## Seen before

Searched: updateActivationPendingSince | Restart cooldown | gatedRestart fence (src/core/AutoUpdater.ts, tests, this week's cars, 13 Nov failure)
Found: 13 Nov 2026 the same 'spawned 2, expected 1' first-pass failure, retried green and not fixed
Differs: this names and closes the race between the hold-ended retry and the explicit call.

## Second-pass review

**Reviewer:** Safe Build Updates, an independent session that wrote none of this change and owns the install path, 12 Dec 2026 18:36 PT: CONCUR on exact tree b7581a09.

> The console's forward-retry after activation-failed and a second booked install never go through the AutoUpdater: they restart the process, and the fence and the in-flight field live only in process memory, so the new process starts unfenced. An in-process apply of a newer version is not blocked: the fence only pauses verify admission. No path found that stays fenced when it should clear. 'Never forever' needs a later gatedRestart call after 30 min; without one, the reader's existing 120-minute pause bound caps verify admission, the same as before for the winner's own fence. This week's install records show no double spawn.
