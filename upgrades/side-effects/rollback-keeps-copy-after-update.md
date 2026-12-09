# Side-Effects Review — a successful update keeps the install it replaced

## Summary of the change

`UpdateChecker.applySelectedUpdate()` used to delete `shadow-install.previous` right after a successful promotion, and then save rollback info naming the version that folder held. The delete is removed: the folder stays as the local copy of the rollback target. `retireLeftoverPrevious()` is unchanged in behaviour (its comment and log line now describe the kept copy); it still runs only directly before promotion, after a candidate has validated, so the next successful update replaces the kept copy.

## Decision-point inventory

- After a successful update: `shadow-install.previous` was deleted; now it is kept.
- Before the next promotion: the sweep retires the kept copy, as it already retired any leftover; unchanged.

## 1. Over-block

None. Promotion still finds no backup in the way, because the sweep removes the kept copy directly before it. The custody refusals are unchanged; a custody record was already the only thing that kept the folder through the old delete.

## 2. Under-block

None. No check is loosened.

## 3. Level-of-abstraction fit

The change removes one step in the one function that promotes. The sweep needs no rollback-target rule: its only callers run it directly before promotion, where the folder is always about to be replaced and the rollback info is about to be rewritten to name its replacement.

## 4. Signal vs authority compliance

No signal or authority added.

## 4b. Judgment-point check

No LLM judgment is added or changed.

## 5. Interactions

- Rollback: after a bad update the folder holds exactly the version the rollback info names, so `rollback()` takes its local path (validate, swap, no registry call). This is the named harm removed: with the registry unreachable or the new version crashing, there was no local way back.
- Startup: the supervisor, both boot wrappers and the shadow-restore helper use the folder only when the active install is missing. With the active install present they ignore it, so a kept copy changes nothing at startup.
- Interrupted-promotion recovery at the top of an update (active missing, backup present) is unchanged.
- Development artifacts: rollback info records the release version with the development suffix stripped, so a kept development copy does not match and a rollback still reinstalls from the registry, as before. The sweep still replaces that copy at the next promotion.
- If the running module's version differs from the active folder's version (an update promoted but not yet restarted, then another update), the kept copy may not match the rollback info; the rollback then takes the registry path as before, and the sweep retires the copy only after the reinstall validates.
- Disk: every machine that has updated keeps one extra install folder (one Instar install with its native modules) permanently, where before it existed only between promotion and cleanup.

## 6. External surfaces

None. Result messages are unchanged. One console warning line in the sweep is reworded.

## 7. Multi-machine posture

Per machine, like the install folders.

## 8. Rollback cost

Revert the commit. Kept folders are retired by the next update's sweep either way; nothing else to undo.

## Conclusion

A machine that takes a bad update keeps a validated local way back to the version it came from.

## Second-pass review

**Reviewer:** Increasing Throughput (a peer session, not the author's subagent). CONCUR, message 148e5cfc, harm-only, one round. It checked that no startup path uses `shadow-install.previous` unless the active install is missing, and that the disk cost is about 0.8 GiB (the Studio has 29 GiB left above its 23 GiB floor). M5 screen GREEN (22:50) on this tree.

## Evidence pointers

- Code: src/core/UpdateChecker.ts applySelectedUpdate (after the promotion loop), retireLeftoverPrevious.
- Tests: tests/unit/UpdateChecker.test.ts, three new cases and two amended ones; tests/integration/development-artifact-update.test.ts, one amended expectation.
- Spec: docs/specs/rollback-keeps-previous.md, Design item 4.
