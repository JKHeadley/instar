# Side-Effects Review — Group: a green change whose merge failed only on reading GitHub can be offered again; five unit test files run faster on fake clocks

**Version / slug:** `group-merge-read-reoffer-and-unit-clocks`

**Change class:** correction — corrects: observed: on 14 Dec 2026 pull request 4707 passed its full run, its merge hand-off failed on a GitHub read, and it merged about eleven minutes later through the ordinary watcher; the same day five unit test files took 10 to 16 s each — surface: a green pull request whose hand-off fails on a GitHub read can be offered again sooner; unit test time

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A green hand-off that failed only on reading GitHub is read again and can be offered again, from a shared in-memory budget held by the lease holder of up to three re-offers per pull request head per process, with the ordinary merge gates unchanged; replaces pull request 4709, whose full run failed on an unchanged test that still expected a single re-offer | merge-read-reoffer.md | its changed unit and integration files on the Mini publisher's node, including tests/integration/local-verify-routes.test.ts 21 of 21 |
| The Development page test advances its clock instead of waiting in real time (file 11.8 s in Studio history) | console-development-clock.md | its test file, 45 of 45 on both node builds; type check passed |
| The updater failure tests skip real restart delays (file 14.1 s in Studio history) | auto-updater-failures-clock.md | its test file, 11 of 11 on both node builds; type check passed |
| The restart-holds test moves its fake clock past the 2 s restart pause: file 16.2 s to 2.3 s | unit-time-restart-holds.md | its test file on the screen node and the Mini publisher's node; type check and the fixed-wait ratchet passed |
| The graceful-updates phase 2 test moves its fake clock past the 2 s restart pause: file 13.2 s to 0.12 s | unit-time-graceful-phase2.md | its test file on the screen node and the Mini publisher's node; type check and the fixed-wait ratchet passed |
| The origin config-reader test advances a fake clock past its two 5 s read timeouts: file 10.2 s to 0.04 s | unit-time-config-reader.md | its test file on the screen node and the Mini publisher's node; type check and the fixed-wait ratchet passed |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Stacked on group 54:** composed on group 54's head (pull request 4711), on main after it lands; none of these members touches group 54's files.
- **Replaces 4709:** the re-offer member is pull request 4709's change with its integration test corrected for the budget of three; 4709 is closed as replaced when this publishes.
- **Shared files:** the six members share no file with each other; they merge onto group 54's head without conflict.
- **Before READY:** the Laptop ran the 31 ratchet tests and the Mini publisher's own node ran every changed test file, both on the composed tree.

## Self-action
unbounded-self-action: none; bounded: the lease holder keeps a shared in-memory budget of up to three re-offers per pull request head per process; every re-offer passes the ordinary merge gates unchanged; the other five members change test files only; no configuration, migration or state format change.

## Signal vs authority
The re-offer acts only on a pull request the ordinary gates already passed, and each re-offer goes through those gates again; a failed GitHub read is a signal to read again, never an authority to merge. The five clock members are test files only.

## Multi-machine posture
Only the machine holding the merge lease re-offers; the budget is in memory on that machine and is not shared across machines or kept across a restart. The five clock members are test files only.

## Rollback cost
Revert the commit. The budget lives in memory only; no state, no migration, no config.

## Seen before

- **Searched:** each member's own record, pull request 4709's full run, and the record of pull request 4707's merge
- **Found:** 14 Dec 2026, pull request 4709 failed its full run at tests/integration/local-verify-routes.test.ts because that unchanged test expected one re-offer; 14 Dec 2026, pull request 4707's hand-off failed on a GitHub read and it merged about eleven minutes later through the ordinary watcher
- **Differs:** the corrected test drives all three re-offers and proves there is no fourth; the five clock members are new.

## Second-pass review

**Reviewer:** Scaling, independent non-author, CONCUR on the revised group record. All six members match the composed tree across 34 distinct paths. The lease holder shares a budget of up to three re-offers per head per process and retains the ordinary merge gates. I verified all 714 cases across the 12 changed files on the Mini, including the corrected exhaustion case and all 21 route cases, all 279 cases across the 31 ratchet files on the Laptop, the static check and the type check. The full run remains separate.
