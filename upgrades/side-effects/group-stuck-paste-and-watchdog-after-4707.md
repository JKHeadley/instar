# Side-Effects Review — Group: stuck paste recovered every time, watchdog repairs run on the agent's own node; on main after group 51

**Version / slug:** `group-stuck-paste-and-watchdog-after-4707`

**Change class:** correction — corrects: observed: two hand-offs typed into an idle session sat unsubmitted for 9 minutes because the stuck-paste retry was spent once per session — surface: session monitor stuck-paste retry

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A pasted message stuck in a session's input box is submitted again every time it is seen, not only once per session | stuck-paste-retry.md | Mini runs on this code on group 51's head 142ec6ae: its own test with the injection and owner dialog tests that share its source file, 90 of 90; the 31 ratchet tests, 279 of 279; its test on the Mini publisher's node, 9 of 9; an earlier full Mini run of the same source change: unit 15330 of 15333, integration 343 of 346, e2e 430 of 430 |
| The watchdog runs the restore helper and re-points a broken node link with the agent's own node (override, its node link, the node last seen healthy, then the machine list) instead of the first system node it finds | watchdog-agent-node.md | Mini runs on this code merged onto group 51's head 142ec6ae: its re-run set, unit 61 of 61 and integration 11 of 11 (with the decision-surface lint that reads the shared baseline); the 31 ratchet tests, 279 of 279; its new test on the Mini publisher's node, 7 of 7 |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **On main after group 51:** composed on group 51's tested tree (pull request 4707, head 142ec6ae) and committed on main once that pull request has landed with its tree unchanged.
- **Shared files:** the two members share no file. The stuck-paste fix was cut on group 51's head (its SessionManager.ts change merges with the owner dialog fix there without conflict) and its tests with the owner dialog tests ran on that tree. The watchdog change shares scripts/blocking-decision-surfaces-baseline.json with group 51; it merges without conflict (only the watchdog's own entry changes) and its re-run set, including the lint that reads that file, ran on the merged tree.
- **Before READY:** the 31 ratchet tests and both changed test files on the Mini publisher's own node were run on the composed tree.

## Self-action
unbounded-self-action: none; the stuck-paste fix retries a submit only for a paste it can see is stuck and never into a dialog; the watchdog chooses which node runs a repair it already runs, not whether it runs.

## Signal vs authority
The watchdog's repairs and refusals are unchanged; only the node that runs them differs, and its record is kept in the watchdog's own state, not in any agent's home.

## Multi-machine posture
Machine-local: each machine's sessions, watchdog state and node links are its own; nothing replicates.

## Rollback cost
Revert the commit. No state, no migration, no config.

## Seen before

- **Searched:** each member's own Seen before section, main's history for stuckPaste, the fixed-wait ratchet and the watchdog's node choice
- **Found:** 14 Dec 2026, a hand-off sat 9 minutes unsubmitted in an idle session; 14 Dec 2026, pull request 4706 failed the fixed-wait ratchet on this fix's test; 14 Dec 2026, the Mini's watchdog would run the restore helper on a node that refuses its copy
- **Differs:** the stuck-paste fix now waits on the injection's own effect instead of a fixed sleep; the watchdog change is new.

## Second-pass review

**Reviewer:** Version Compatibility (non-author), 14 Dec 06:49 PT, CONCUR: both members' changed files are byte-equal in the group tree, the shared blocking-surfaces baseline equals a merge onto the group 51 head and its watchdog pin matches the file; the watchdog test's one revised line only routes a link removal through the safe-delete helper; both test ratchets pass; the only other paths are the trace and this record.
