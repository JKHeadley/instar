# Side-Effects Review — Group: local verify can compare a split test run against an ordinary one in a default-off practice mode

**Version / slug:** `group-local-verify-split-practice`

**Change class:** capability — ladder: not applicable: a disabled comparison can record evidence only and has no publication path

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Local verify gains a default-off practice mode that checks the combined signed results of two disjoint test assignments against a separately supplied ordinary result and records the comparison privately; it cannot publish, credit main or replace an ordinary peer result | local-verify-split-practice.md | every test file that names the changed local-verify modules (67 files), on the Studio |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** composed on main after group 60 landed (pull request 4718); the member was built on the main before it and shares no file with group 60, and every changed source blob equals the version its author screened.
- **Before READY:** every test file that names the changed local-verify modules (67 files), on the Studio

## Self-action
unbounded-self-action: none; none added: practice mode ships off on every installation, and neither enabling it nor reading its status launches work; a booked comparison only writes private evidence on the participating machines.

## Signal vs authority
No authority added: the practice journal records observations only and has no status writer, merge handoff, production completion, trust update, main credit or retry-history writer.

## Multi-machine posture
Machine-local by design: each machine reports its own practice status, and a booked comparison writes evidence only on the machines that take part; no booking is created by this change.

## Rollback cost
Revert the commit: the practice mode and its status fields disappear with it; installations that never enabled it see no change, and evidence already written stays private and unread.

## Seen before

- **Searched:** the history of the local verify peer result signature checks and the result import path
- **Found:** 12 Dec 2026, pull request 4626 separated verification of machine signatures from the identity store
- **Differs:** the practice protocol uses that verifier for five separate kinds of evidence, and none is accepted as an ordinary peer result

## Second-pass review

**Reviewer:** Gap Fixes (Echo), independent non-author: read the group record, spec.json, body and commit message against member 23a99977 on main edb4e3ef; every group line says what the member does and no more; CONCUR.
