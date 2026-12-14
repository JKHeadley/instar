# Side-Effects Review — Shadow-install restore: a lock error is named, and the local copy works on node 26.10

**Version / slug:** `shadow-restore-lock-error-named`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Gap Fixes Go Live (non-author)`

**Change class:** correction — corrects: observed: a reviewer of the shadow-restore race fix (14 Dec) found that a disk or permission error while taking the restore lock was reported as 'another restore of this install is running' — surface: the restore helper's refusal message (src/templates/scripts/instar-shadow-restore.mjs), its unit test file and its pin in scripts/blocking-decision-surfaces-baseline.json

## Summary of the change

When the restore helper could not take its lock because of a real error (a permission or disk fault while writing or reading the lock, or in the takeover folder), it refused with the same words as a busy lock: "another restore of this install is running". The callers log that line, so a fault that will not clear by itself looked like a race that would. The helper now keeps the error that stopped the lock and, in that case only, refuses with "refused: the restore lock could not be taken (<the error's message>); nothing changed". The exit code is the same 3, nothing is written or removed, and a truly busy lock keeps its old message.

**Revision 1 (14 Dec): the local copy works on node 26.10.** The group carrying this change was refused at the publisher's pre-push check on the Mini: two existing cases (a development build copied from a matching local copy) exited 1. Cause, reproduced by hand: the helper creates an empty staging folder, then copies the source folder onto it with errorOnExist; some Node versions refuse that as EEXIST: v24.22.3 (the node the Mini publisher's pre-push check runs, read from the publisher) and v26.10.0, while v20.12-v20.20, v22.23.5, v24.14.1 and v26.13.0 allow it. The failing boundary between Node releases is unknown. The line came in with #4428 on 8 Dec and was on main; the Mini screen lane pins node v24.14.1, which allows it, so no screen saw it. The copy now goes entry by entry into the empty staging folder (no entry exists there, so errorOnExist keeps its meaning). The test file's exit-code checks now print the helper's stdout and stderr on failure, so a future failure names its cause.

**Proportion:** Tier 1, 1 helper script (one variable, two catch blocks, one refusal line, the copy loop), 1 test file (one new case, failure messages), 1 pin update, 1 commit.

## Decision-point inventory

- `takeLock` catch blocks — modify — they now keep the error that stopped the lock; the decision (refuse) is unchanged.
- the refusal after `takeLock` — modify — which of two refusal messages is printed; the exit code is unchanged.

## 1. Over-block
None added: the same cases refuse with the same exit code.
## 2. Under-block
None added: no case that refused now proceeds.
## 3. Level-of-abstraction fit
The message is chosen where the refusal is printed, from the error takeLock already caught.
## 4. Signal vs authority compliance
- [x] No — the change is to a message, not to a decision.
## 4b. Judgment-point check (Judgment Within Floors standard)
No new heuristic.
## 5. Interactions
The copy loop copies the same entries with the same options (recursive, symlinks kept as written, no overwrite), including hidden entries and symlinks (checked by hand).
The fleet watchdog logs the helper's line after HEAL-REFUSED, the lifeline preflight after "restore refused", and the boot wrappers after "Restore did not complete"; each now shows the real error. None of them matches on the message text; they branch on the exit code, which is unchanged.
## 6. External surfaces
Log lines only. The error message can include the lock file's path inside the agent's own state folder.
## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator surface — log text read by agents and people debugging a failed restore.
## 7. Multi-machine posture (Cross-Machine Coherence)
Machine-local, as before.
## 8. Rollback cost
Low. Reverting restores the single busy message.

## Seen before

- **Searched:** the shadow-restore race fix's review (pull request 4702, 14 Dec) and the original change's record (upgrades/side-effects/watchdog-heal-keeps-version.md).
- **Found:** 2026-12-14, the reviewer of pull request 4702 noted that an error in the new takeover folder is reported as a busy restore, and the original takeLock (2026-12-08) already turned any lock error into the same busy refusal.
- **Differs:** this change keeps the same refusal (exit 3, nothing changed) and only names the error, for both the old and the new error paths.

## Conclusion
A message-only correction that stops a real disk or permission fault from being read as a busy lock.

## Second-pass review

**Reviewer:** Gap Fixes Go Live, an independent session that wrote none of this change, 14 Dec 2026 05:57 PT: CONCUR on revision 1, f1d1c658 (tree 23520fcd, parent main cbbe061b). The local copy now walks readdirSync(from) into the mkdtemp-made empty staging folder with the same cpSync options. readdirSync returns hidden entries, and a top-level symlink is copied as a link. The read-back version and entry-point check and swapIn are unchanged, so a short copy still fails closed with exit 1. The pin sha256 8cd333d8 equals the member's helper bytes, and its reason states the change. The test edits only add stdout and stderr to each exit-code message, beside the lock-error case I read before. Source review only; I ran no tests.


**Reviewer (before revision 1):** Gap Fixes Go Live, an independent session that wrote none of this change, 14 Dec 2026 05:11 PT: CONCUR on a0ef7641: takeLock keeps the error only on the two paths that return at once (a non-ENOENT lock read and the outer catch, which also catches tryCreate, enterTakeover and leaveTakeover throws), so a live holder, a held takeover folder and a moved-back lock still give 'another restore of this install is running'; every new path ends in the same exit 3 before any lock, staging or npm step; the pin matches the new helper bytes (5bee129e); a source replica of the whole-source ratchet over the member passes.

## Evidence pointers
- Copy loop, run by hand on the Mini under node v24.22.3 (the publisher's pre-push node), v26.10.0, v24.14.1, v20.20.2, v20.18.0, v20.12.0 and on the Studio under v22.23.5: both copy cases (matching .previous with a symlink and a hidden file; held-previous only) restore and exit 0 on every node; the old helper fails both on v24.22.3 and v26.10.0 and passes on the others. Which Node releases refuse the old copy is not known beyond these seven: the failing boundary is unknown, so the fix does not depend on it.
- Run outside the suite on a read-only state folder: exit 3 with "refused: the restore lock could not be taken (EACCES: permission denied, open '…shadow-install.restore.lock.tmp-…'); nothing changed", no lock file left; the six-racer harness on the new bytes still gives one install per round (20 of 20).
- tests/unit/shadow-restore-helper.test.ts: new case (read-only state folder: refused by EACCES, not as a busy restore; skipped when run as root).

## Class-Closure Declaration (display-only mirror)
No agent-authored-artifact defect — not applicable. No self-triggered controller is added or modified.
