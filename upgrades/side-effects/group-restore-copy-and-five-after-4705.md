# Side-Effects Review — Group: restore helper local copy works on every node, recovered history test clock, owner dialog looks again, ratchet false positive, peer run last answer, unconfirmed orders not overdue; on main after group 49b

**Version / slug:** `group-restore-copy-and-five-after-4705`

**Change class:** correction — corrects: observed: a reviewer of the shadow-restore race fix (14 Dec) found that a disk or permission error while taking the restore lock was reported as 'another restore of this install is running' — surface: the restore helper's refusal message (src/templates/scripts/instar-shadow-restore.mjs), its unit test file and its pin in scripts/blocking-decision-surfaces-baseline.json

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The shadow restore helper copies a local build entry by entry into its empty staging folder, so the copy works on every node tested (two node releases refused the old folder copy), and a disk or permission error while taking its lock is named | shadow-restore-lock-error-named.md | Mini run on this code on main cbbe061b: unit 15846 of 15849 (3 skipped, the ratchet included), integration 103 of 103, e2e 95 of 95, none failed; its test file again on the Mini publisher's node: 19 of 19 |
| The recovered Telegram history test checks its result at the stored retry deadline instead of a fixed clock | recovered-telegram-history-clock.md | Laptop run of its test file on main 30189f84: 3 of 3 passed; again on the Mini publisher's node on this code: 3 of 3 |
| The account-owner dialog answer reads an unreadable frame again instead of giving up, and retries an unverified answer up to three times; every Enter still needs a verified focus | owner-dialog-reread.md | Mini run on this code on main 30189f84 (test file text differing only in one stale case): type check 0, lint 0, integration 347 of 350 (3 skipped), e2e 437 of 437, unit all passed but that case; its two own test files on the final code: 52 of 52 on the Mini screen node and 52 of 52 on the Mini publisher's node |
| The whole-source ratchet no longer counts a test that reads one src file passed as separate path parts | ratchet-src-file-args.md | Laptop run on this code on main 30189f84: unit 14210 of 14213 (3 skipped), integration 51 of 51, e2e 16 of 16, none failed |
| A peer run's last answer shows on the coordinator's status, display only | peer-run-last-answer.md | Mini run on this code on main 30189f84: unit 15186 of 15189 (3 skipped, the ratchet included), integration 143 of 143, e2e 80 of 80, none failed |
| An order that was never confirmed no longer counts as overdue | orders-proposal-deadlines.md | Mini run on this code on main 30189f84: unit 20255 of 20264 (9 skipped, the ratchet included), integration 508 of 508, e2e 549 of 549, none failed; its own ten test files run again on group 49b plus this change (the one file both change): 259 of 259 unit, 9 of 9 integration, 3 of 3 e2e |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **On main:** composed on main as it stands (cbbe061b, group 49b landed); pull request 4706 is held for a repair in its stuck-paste member, and its three other members ride here unchanged.
- **Shared files:** checked with a shared-path pass and a merge of the whole set: no two members share a file. Two share a file with group 49b, already on main: the owner dialog fix (src/core/SessionManager.ts) and the orders fix (src/server/routes.ts); each merges onto main without conflict, and each one's own test files were run on main plus that change.
- **Before READY:** every ratchet test listed under tests/unit on this tree and the full run's generated first-part selection were run on the composed tree; each changed test file was also run on the Mini publisher's own node.

## Self-action
unbounded-self-action: none; the restore helper still refuses where it refused, now naming a lock error, and copies into a folder it just made empty; the owner dialog answer only re-reads and retries a verified key; the others change a test rule, show a read-only field, or keep unconfirmed orders out of overdue counts.

## Signal vs authority
The restore helper's refusal exit and place are unchanged; the owner dialog answer keeps every verification and an unrecognised dialog still gets no key; the peer run fields are display only; an unconfirmed order is left out of overdue counts on its recorded state. The history change is test-only.

## Multi-machine posture
Machine-local: each machine's restore lock, shadow install, session dialogs and verification status are its own; replicated orders are validated before replay and keep their recorded confirmation state.

## Rollback cost
Revert the commit. No state, no migration, no config.

## Seen before

- **Searched:** each member's own Seen before section, and main's history for cpSync errorOnExist, the restore lock and accountOwnerDialog
- **Found:** 14 Dec 2026, the group 50 publish refused at the Mini pre-push because the local copy failed under the publisher's node; 13 Dec 2026, a swap's resumed session died after the owner dialog answer gave up; 11 Dec 2026, the original owner dialog fix; 8 Dec 2026, the restore race fix that added the folder copy; 14 Dec 2026, pull request 4704 failed the whole-source ratchet; 13 Dec 2026, unconfirmed orders showed as overdue
- **Differs:** each member fixes the case its record names; the restore copy keeps the race fix and changes only how files are copied; the dialog change keeps the 11 Dec verification.

## Second-pass review

**Reviewer:** Version Compatibility (non-author), 14 Dec 06:16 PT, CONCUR: each of the six members' changed files is byte-equal in the group tree, the two files main also changed equal merges of their members onto main; no two members share a path; both test ratchets pass on the composed tree; the only other paths are the trace and this record.
