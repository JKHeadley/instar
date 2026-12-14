# Side-Effects Review — Group: stuck paste recovered every time, ratchet false positive, peer run last answer, unconfirmed orders not overdue; on main after group 49b

**Version / slug:** `group-stuck-paste-and-three-after-4705`

**Change class:** correction — corrects: observed: two hand-offs typed into an idle session sat unsubmitted for 9 minutes because the stuck-paste retry was spent once per session — surface: session message delivery (src/core/SessionManager.ts, src/core/stuckPaste.ts)

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A pasted message stuck in a session's input box is submitted again every time it is seen, not only once per session | stuck-paste-retry.md | Mini run on this code on group 49b's head 1e390068: unit 15330 of 15333 (3 skipped, the ratchet included), integration 343 of 346 (3 skipped), e2e 430 of 430, none failed |
| The whole-source ratchet no longer counts a test that reads one src file passed as separate path parts | ratchet-src-file-args.md | Laptop run on this code on main 30189f84: unit 14210 of 14213 (3 skipped), integration 51 of 51, e2e 16 of 16, none failed |
| A peer run's last answer shows on the coordinator's status, display only | peer-run-last-answer.md | Mini run on this code on main 30189f84: unit 15186 of 15189 (3 skipped, the ratchet included), integration 143 of 143, e2e 80 of 80, none failed |
| An order that was never confirmed no longer counts as overdue | orders-proposal-deadlines.md | Mini run on this code on main 30189f84: unit 20255 of 20264 (9 skipped, the ratchet included), integration 508 of 508, e2e 549 of 549, none failed; its own ten test files run again on group 49b plus this change (the one file both change): 259 of 259 unit, 9 of 9 integration, 3 of 3 e2e |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **On main after group 49b:** composed on group 49b's tested tree (pull request 4705, head 1e390068) and committed on main once that pull request has landed with its tree unchanged; its trace covers every source, test and script path it adds to that tree.
- **No shared file:** checked with a shared-path pass and a merge of the whole set: no two members share a file. Two members share a file with group 49b: the stuck-paste fix was re-cut on group 49b's head and differs from the read version only by keeping both import lines in SessionManager.ts (Version Compatibility (non-author), 14 Dec 05:22 PT, CONCUR on the re-cut tree 00a59e75: rebuilt from the patch on the group 49b head; the only resolution is keeping both import lines; every changed line equals the screened version's); the orders fix shares src/server/routes.ts, merges onto group 49b's head without conflict, and its own test files were run again on group 49b plus the orders fix.
- **Ratchet on the composed tree:** the whole-source ratchet test was run on this composed tree before publish, as the rule for a moved or stacked base requires.

## Self-action
unbounded-self-action: none; the stuck-paste fix retries a submit only for a paste it can see is stuck and never into a dialog; the others change a test rule, show a read-only field, or keep unconfirmed orders out of overdue counts.

## Signal vs authority
The peer run fields are display only; nothing reads them to decide. An unconfirmed order is left out of overdue counts and reminders on its recorded state, not on a judgment.

## Multi-machine posture
Machine-local: each machine's sessions and verification status are its own; replicated orders are validated before replay and keep their recorded confirmation state.

## Rollback cost
Revert the commit. No state, no migration, no config.

## Seen before

- **Searched:** each member's own Seen before section, and main's history for stuckPaste, restore lock and peers.reserved
- **Found:** 14 Dec 2026, a hand-off sat 9 minutes unsubmitted in an idle session; 14 Dec 2026, pull request 4704 failed the whole-source ratchet; 13 Dec 2026, unconfirmed orders showed as overdue; earlier dates are in each member's record
- **Differs:** each member fixes the case its record names; none repeats an earlier change.

## Second-pass review

**Reviewer:** Version Compatibility (non-author), 14 Dec 05:56 PT, CONCUR: each of the four members' changed files is byte-equal in the group tree, the orders fix's routes file equals a merge of it onto the group 49b head; no two members share a path; the restore-helper change is wholly absent; the only other paths are the trace and this record.
