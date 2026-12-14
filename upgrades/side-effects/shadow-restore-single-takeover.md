# Side-Effects Review — Shadow-install restore: one contender at a time takes over a dead lock

**Version / slug:** `shadow-restore-single-takeover`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Version Compatibility (non-author)`

**Change class:** correction — corrects: observed: on the Studio's main check of 14 Dec the unit test "six restores racing for a dead run's lock: exactly one installs" saw two installs, the leftover race the original change recorded — surface: the restore helper's lock takeover (src/templates/scripts/instar-shadow-restore.mjs) and its unit test file

## Summary of the change

The restore helper takes a lock file before it restores a missing shadow install. When the lock's owner is dead, a contender takes the lock over: it reads the lock, renames it aside, and keeps going only if what it moved is what it read; otherwise it puts the lock back. Two contenders that read the same dead lock can interleave: the slower one moves the winner's fresh lock aside, and while it puts it back a third contender creates its own lock, so two restores install at once. The original change recorded this as a residual (three-way race, two holders).

This change adds a takeover folder (`shadow-install.restore.lock.takeover`, an exclusive mkdir). Only the contender holding that folder judges and removes a stale lock; any other contender that needs a takeover yields with the existing "another restore of this install is running" refusal. Inside the folder, a dead lock cannot change between the read and the rename, because its owner is dead and every other remover is shut out. A takeover folder older than 60 seconds was left by a run killed mid-takeover (a takeover takes milliseconds); it is removed once and the mkdir is retried. An unexpected error while making, reading or removing the folder (anything but "already held" or "already gone") is not swallowed: it reaches takeLock's existing handler, which refuses with exit 3 and changes nothing. Creating a lock where none exists is unchanged.

**Proportion:** Tier 1, 1 helper script (one function plus two small helpers), 1 test file (two new cases), 1 commit.

## Decision-point inventory

- `enterTakeover` — add — whether this run may judge a stale lock now (yes: it made the takeover folder; no: another run is mid-takeover, so yield).
- `takeLock` stale branch — modify — the existing staleness judgment and rename now run only inside the takeover folder.

## 1. Over-block
A run that finds the takeover folder held refuses with exit 3 where before it might have joined the takeover. That is the intended outcome: the holder of the folder is about to take the lock and restore. Exit 3 is the same busy refusal a losing contender already got before this change, and each caller handles it as before: the fleet watchdog logs HEAL-REFUSED and its next run re-checks; the lifeline preflight logs "restore refused"; the boot wrappers stop that boot with exit 1. The number of contenders that get exit 3 does not grow: there is still exactly one winner (before, sometimes two). A takeover folder left by a killed run blocks takeovers for at most 60 seconds.
## 2. Under-block
A live owner older than 15 minutes that releases its lock in the instant between a contender's read and rename can still lead to the put-back path. That needs a restore running longer than its own 6-minute budget plus an exact interleaving; the case this change closes (a dead pid, seen in tests and under load) no longer reaches the put-back. A second residual (non-author note): if a run is killed inside the takeover folder (a window of milliseconds), two later runs that both judge the leftover folder older than 60 seconds can each remove it, and one can remove the other's fresh folder, so both enter; that reverts at worst to the old behaviour, never to a new harm. In the same rare case a boot that must take over a dead lock gets exit 3 (and stops that boot) for up to 60 seconds, until the leftover folder ages out.
## 3. Level-of-abstraction fit
The fix sits in the helper's own lock function, where the race is; no caller changes.
## 4. Signal vs authority compliance
- [x] No — this is a mutual-exclusion primitive, not a judgment surface.
## 4b. Judgment-point check (Judgment Within Floors standard)
No new static heuristic at a competing-signals decision point; the 60-second staleness bound is a liveness floor for a folder held for milliseconds.
## 5. Interactions
The lock file, its content, the release rule (release only your own content) and the staging-folder sweep are unchanged. The takeover folder sits beside the lock in the agent's state folder; the watchdog's stale-lock heal touches a different lock. mkdir is atomic on volumes without hard links too, so the folder works where the lock falls back to an exclusive create.
## 6. External surfaces
None. No message, route or setting.
## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator surface — not applicable.
## 7. Multi-machine posture (Cross-Machine Coherence)
Machine-local by design: the lock and takeover folder guard one machine's own shadow install.
## 8. Rollback cost
Low. Reverting the commit restores the earlier takeover; a leftover takeover folder from the new code is ignored by the old code.

## Seen before

- **Searched:** the original change's record (upgrades/side-effects/watchdog-heal-keeps-version.md, review rounds 2-4) and main's history for lock-takeover race fixes since November.
- **Found:** 2026-12-08, the original change (pull request 4428) recorded the three-way race as a residual and measured 1 of 40 trials with 8 racers giving two installs; no later change addressed it.
- **Differs:** that change narrowed the race with a snapshot compare and put-back; this one removes it for a dead owner by letting only one contender take over at a time.

## Conclusion
A small fix to a recorded residual race that now fails a unit test under load; it changes no caller and no file the helper protects.

## Second-pass review

**Reviewer:** Version Compatibility (non-author), 14 Dec 03:22 PT, CONCUR on tree 0a27ff3c (revision 1): every new rethrow in enterTakeover and leaveTakeover lands in takeLock's outer catch and becomes the existing exit 3 refusal with nothing changed; earlier read of tree 98ad903f stands for the rest of the code.

## Evidence pointers
- Reproduction outside the test suite (copies of both helper versions, 6 racers on a dead-pid lock, 30 rounds each, with a 30 ms pause forced between the rename and the put-back): old helper 29 of 30 rounds with more than one install (4 rounds with an exit 1); new helper 0 of 30. Without the forced pause both gave 0 of 30 on an idle machine.
- tests/unit/shadow-restore-helper.test.ts: the existing six-racer test, plus two new cases (a held takeover folder yields; a stale takeover folder is cleared and the restore proceeds).

## Class-Closure Declaration (display-only mirror)
No agent-authored-artifact defect — not applicable. No self-triggered controller is added or modified.
