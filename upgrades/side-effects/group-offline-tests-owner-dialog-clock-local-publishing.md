# Side-Effects Review — Group: three tests stop depending on the network or on real waiting

**Version / slug:** `group-offline-tests-owner-dialog-clock-local-publishing`

**Change class:** correction — corrects: observed: on 14 Dec 2026 two standards coverage cases in a full run passed only on retry because protected main was unreachable, routine publishing tests reached outside services, and the owner-dialog caller test file spent 21.8 s in real waiting — surface: unit and e2e tests only

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Two standards registry cases measure a local checkout instead of reading protected main from GitHub, and check that the report names that local input; every assertion is kept | offline-standards-coverage.md | Mini runs on this change on main 3f808b20: its changed test file, 39 of 39; the 31 ratchet tests, 279 of 279 |
| The owner-dialog caller test runs on a fake clock: the file goes from 21.8 s to 24 ms with its assertions unchanged | owner-dialog-test-fake-timers.md | Mini runs on this change on main 3f808b20: type check; the file 18 of 18 on the screen node and 18 of 18 on the Mini publisher's node; the fixed-wait ratchet 2 of 2 |
| The routine Telegraph and private-view tunnel tests run against local stand-ins and assert that no outside connection is made; the live public suite stays a separate, explicitly invoked configuration | local-publishing-tests.md | Mini runs on this change on main 3f808b20: its two changed e2e files in the ordinary e2e configuration, 12 of 12 |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **On main:** composed on main 3f808b20 after group 53 (pull request 4709) failed its full run on a test of its own change; none of these members depends on group 53.
- **Shared files:** the three members share no file with each other or with main since their base; they merge onto main without conflict.
- **Before READY:** the 31 ratchet tests and every changed test file on the Mini publisher's own node were run on the composed tree.

## Self-action
unbounded-self-action: none; test files and one test configuration only; no product code, configuration or state changes.

## Signal vs authority
None: the fixture report is test evidence only and grants no authority.

## Multi-machine posture
None: test-only.

## Rollback cost
Revert the commit. No state, no migration, no config.

## Seen before

- **Searched:** each member's own record, main's history for the standards coverage ratchet, the owner-dialog caller test and the publishing tests
- **Found:** 14 Dec 2026, two standards coverage cases passed only on retry in a full run while protected main was unreachable; 14 Dec 2026, the owner-dialog caller test took 21.8 s in a first step
- **Differs:** all three are new: two remove outside reads from per-change tests, one removes real waiting.

## Second-pass review

**Reviewer:** Version Compatibility, one non-author record read on 14 Dec: the 17 member files are byte-equal in the group tree; the only extra paths are the group record and trace; no path is shared between members; the screens on the union tree are green (57 of 57 unit, 12 of 12 e2e, 279 of 279 ratchets); the record's claims match the members' records and receipts. CONCUR.
