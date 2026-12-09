# Side-Effects Review — the leftover sweep runs only after a candidate validates

## Summary of the change

`UpdateChecker.retireLeftoverPrevious()` used to run first in `applyUpdate()` and in the registry path of `rollback()`, before any download. It now runs after the candidate has validated and the boot wrapper's recovery is in place, directly before `promoteCandidate()`. Nothing else changes: the sweep's own rules (custody record keeps the folder, missing active entry file keeps the folder, otherwise delete) are as they were.

## Decision-point inventory

- When a leftover `shadow-install.previous` is deleted during an update or a registry rollback: was before the download; now after validation, before promotion.

## 1. Over-block

None added. A sweep that declines (custody, no active entry file) or fails to delete still makes `promoteCandidate()` refuse with "Previous install backup still exists", as before; the only difference is that the refusal now comes after the download instead of the promotion failing after it, which was already the case.

## 2. Under-block

None. Every case that deleted the leftover before still deletes it when the update or rollback reaches promotion.

## 3. Level-of-abstraction fit

The sweep sits beside the promotion it unblocks, in the two callers that promote.

## 4. Signal vs authority compliance

No signal or authority added; the custody record is still only read.

## 4b. Judgment-point check

No LLM judgment is added or changed.

## 5. Interactions

- Interrupted-promotion recovery (active install missing, backup present) still runs first, unchanged.
- A rollback whose local copy of its target fails validation keeps that copy if the registry download or the reinstall's validation fails, so the crash path can try again instead of being left with a broken current version and no local way back.
- Disk: during a download the machine briefly holds three install folders (active, previous, candidate) instead of two. The candidate was already the largest of these. Since a successful update now keeps the install it replaced (upgrades/side-effects/rollback-keeps-copy-after-update.md), the previous folder is normally present.

## 6. External surfaces

None. Result messages are unchanged.

## 7. Multi-machine posture

Per machine, like the install folders.

## 8. Rollback cost

Revert the commit. No state to undo.

## Conclusion

A failed download or validation no longer costs the machine its only local copy of the previous version.

## Second-pass review

**Reviewer:** Increasing Throughput (CONCUR, message 757d758f, 21:30 8 Dec, harm-only). It checked that the sweep still runs on both promotion paths once a candidate validates, that a failed download or validation keeps the previous copy, and that no path skips a needed sweep or leaves two previous folders after a successful promotion.

## Evidence pointers

- Code: src/core/UpdateChecker.ts applyUpdate (promotion step), rollback (registry path), retireLeftoverPrevious.
- Tests: tests/unit/UpdateChecker.test.ts, four new cases listed in docs/specs/rollback-keeps-previous.md.
- Spec: docs/specs/rollback-keeps-previous.md, Design items 1 and 3.
