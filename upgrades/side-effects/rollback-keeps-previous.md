# Side-Effects Review — a rollback restores from its local copy

## Summary of the change

`rollback()` validates a runnable previous copy of its target and swaps it in without the registry, falling back to the registry path when validation fails. A custody record beside the folder (`shadow-install.previous.custody.json`) makes `applyUpdate()` and `rollback()` refuse before any install or file change, and the leftover sweep and both post-success deletes skip the folder while a record exists. An unreadable or version-mismatched record is reported as `UpdateChecker.previousCustody`; the folder is held either way.

## Decision-point inventory

- How a rollback gets the target version: was always the registry; now a validated local copy first, the registry otherwise.
- Whether an update or rollback runs while a custody record exists: refuses before any change (new).
- Whether the sweep or the post-success deletes remove a folder under custody: no longer.

## 1. Over-block

While a custody record exists, every update, exact-version install and rollback on that machine refuses before any install work (one file read each), including the AutoUpdater on each tick. That is the intended hold: each would move or delete the folder. The AutoUpdater tells the user once per hold that updates are held on purpose, not "it didn't work out" every cycle. An "already up to date" check still answers normally, including its restart-needed signal. A record left with no folder beside it (for example after a boot wrapper restored a missing active install) also holds and is reported as orphaned; the record's owner lifts any hold by removing the record.

## 2. Under-block

The boot wrappers and the lifeline supervisor still rename a custody folder into place when the active install is missing; restoring a startable install takes precedence there by design (spec, "Other code that moves the folder"). A runnable previous copy of a different version is still retired by a rollback, as before.

## 3. Level-of-abstraction fit

The custody refusals sit at the top of the two entry points, before any install work, and every delete of the folder in UpdateChecker checks the record. The local restore reuses the existing candidate validator.

## 4. Signal vs authority compliance

The custody record is an authority written by its owner; this code only reads it and never writes or removes it. The mismatch report is a signal only.

## 4b. Judgment-point check

No LLM judgment is added or changed.

## 5. Interactions

- Line steward boot recovery and the crash path: their rollback from the interrupted-cleanup state now restores from the local copy with no registry call, so it works when the registry is unreachable. A custody record makes it refuse once and report, with the install left as it is; no caller retries in a loop or deletes the folder itself.
- AutoUpdater: while a custody record exists each tick refuses before installing, instead of running installs that fail at promotion; the refusal carries `refused: 'custody'` and is announced once per hold, remembered across restarts with the other notification state.
- Line steward: for a repairable version skew, custody is a precondition checked after the fence, memory and repairable checks, before admission is closed or a reservation taken (a restart-only repair still proceeds: it moves no folder), so a hold never pauses the test line and posts one waiting record. If custody appears after that check, the install returns `custody-hold` and the steward closes its reservation as superseded, so the lead never charges the machine a failed repair rung for a deliberate hold. If custody appears between a staged steward install and its restart, the boot-time rollback is refused once and the staged version stays active.
- Antigravity roll-forward: a custody hold sends a hold-specific owner message instead of the failed roll-forward alert. The exact-version route answers it with 409 (a hold, like applier-busy), not 500.
- A rollback that stops after its swap leaves the rolled-from version in an unread `shadow-install.pending-<uuid>` folder; nothing sweeps those today, as with an interrupted registry install. A swap whose move-back also fails keeps the current install at its pending name and says so.
- Startup recovery: if a local restore stops between its two renames, the active path is empty and the boot wrapper or supervisor restores the copy, which is the target.
- The transition spec's retained-* rename is unaffected; One Decision Card aligns its wording to this record's name and shape.

## 6. External surfaces

No API, config or dashboard change. Update and rollback results carry new refusal texts and an optional `refused: 'custody'` field; the AutoUpdater sends one new message per hold.

## 7. Multi-machine posture

Per machine, like the install folders. No machine has a custody record until its custody owner writes one.

## 8. Rollback cost

Revert the commit. No state to undo; custody records written meanwhile are inert without this code.

## Class-Closure Declaration

Defect class `unbounded-self-action`, closure `guard`, citing tests/unit/self-action-convergence.test.ts (enforcement: ratchet). The self-triggered actions this change touches converge:
- Line steward (`line-steward-repair`, already registered in src/testing/selfActionRegistry.ts and proven by that ratchet): the change only adds a wait. Under custody it returns `custody-hold` before closing admission or taking a reservation, so it emits no restart, install or reservation; it posts one waiting record per change of waiting code, not per tick. A custody race closes its reservation once as superseded.
- AutoUpdater custody notice: at most one message per distinct hold, the announced hold persisted in the updater's state so restarts do not repeat it (tests/unit/AutoUpdater-custody-hold.test.ts); any other result clears it.
- Rollback from the local copy: one swap per rollback call, no retry loop; refusals under custody do nothing.

## Conclusion

A rollback keeps and uses the local copy of the version it restores, so it no longer depends on the registry for a copy it already had, and custody owners get a record that holds a previous install in place without changing its contents.

## Second-pass review (if required)

An independent code reviewer (a fresh subagent that wrote none of this) reads the staged change before commit.

## Evidence pointers

- Assignment: Chief of Staff 6119522a item 3; custody constraint from One Decision Card cad5764c (agent messages).
- Code: src/core/UpdateChecker.ts applySelectedUpdate, installExactVersion, retireLeftoverPrevious, previousCustodyHold, rollback; src/core/AutoUpdater.ts applyPendingUpdate, applyExactVersion, saveState/loadState; src/core/types.ts UpdateResult; src/localVerify/lineSteward/PeerSteward.ts, wiring.ts, lineStewardRoutes.ts; src/commands/server.ts (steward wiring); src/commands/antigravityWiring.ts.
- Tests: tests/unit/UpdateChecker.test.ts, tests/unit/AutoUpdater-custody-hold.test.ts, tests/unit/line-steward-peer.test.ts.
