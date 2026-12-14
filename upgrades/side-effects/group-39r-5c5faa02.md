# Side-Effects Review — Group 39 composition (six changes on 5c5faa02; the re-cut with every green member)

**Version / slug:** `group-39r-5c5faa02`

**Change class:** correction — corrects: observed: Group 39 publishes six separately reviewed changes on 5c5faa02 (after group 38's landing), and the publisher needs one group record and one trace that covers every changed src and test file — surface: the combined tree only, each member keeps its own record

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The pre-push execution-report tests: a truncated report keeps exit 7 without a retry, and duplicate failed rows retry only the failed file once and keep retry exit 3 (tests only) | pre-push-execution-report-tests.md | screen 1048 GREEN |
| The stop-check event link: each Jev-first stop check records a provenance event the decision can be traced back to (CMT-2880) | cmt-2880-stop-check-event-link.md | screen 1050 GREEN |
| Last-green order: a late green on a head that is not a proven descendant of the credited last green keeps that last green | main-green-order.md | screen 1057 GREEN |
| Squash-audit head proof: a squash landing that only adds an audit report keeps equal-tree credit when the record binds the PR head and the landed tree | squash-audit-head-proof.md | screen 1057 GREEN |
| A deferred main run records why it was deferred (B40) | local-verify-main-deferral-cause.md | screen 1057 GREEN |
| Daily loss counters: a read-only, bearer-gated GET /local-verify/losses?day= | local-verify-loss-counters.md | screen 1061 GREEN |

Each member's own record carries its review, change class, rollback and self-action declaration.

## Decision points
- **Shared file, joined by merge:** last-green, squash-audit and B40 all change src/localVerify/LocalVerifyService.ts and its test in separate hunks; they were screened together as one tree (1057, 8b283c53 on 0132ab83) and joined here by a three-way merge with group 38's own change to that test. The retry-report tests (built on 60deea50), CMT-2880 (on 87920aa4; its routes.ts hunk equals the reviewed diff) and the loss counters (on 43d91ecd) change disjoint paths; every other member file is the screened blob.
- **Screened as composed:** the screens and the landing type check are named in the PR body; the gate checks both. A member whose screen is not GREEN by the cut drops, and this record is rebuilt on the rest.

## Interaction between members
None found: the three verifier members were screened as one tree; the loss counters only read records; the retry-report member is a test of the pre-push script and CMT-2880 only stop-check provenance.

## Self-action
unbounded-self-action: carried by each member record.

## Signal vs authority
Carried by each member record.

## Multi-machine posture
Same on every machine.

## Rollback cost
Revert the commit; each member also reverts alone.

## Seen before

Searched: group composition trace | combined tree side-effects (records on main, 2026-12-13)
Found: 2026-12-13, group-33 (four members) and group-34 (two), the same shape
Differs: six members over four build bases, joined on group 38's landing (Chief 18:07: one re-cut with everything green, cap six); B38, B11 and B49 go in the next group.

## Second-pass review

**Reviewer:** One Decision Card (non-author of every member), 13 Dec 2026 18:17 PT: CONCUR on the group of six on 5c5faa02 (record tree 7bea892c): the stop-check event link carrying #4412 (screen 1050), the pre-push report tests (1048), the Local Verify trio main green order, squash audit head proof and deferral cause (1057, one tree), and the loss counters route (1061). I read the trio's source against 0132ab83 at 18:15 (the three changes sit in separate functions of LocalVerifyService.ts), and earlier the loss counters (17:10), the report tests (16:59) and the #4412 member. Each member keeps its own record and non-author review; the group adds no code of its own.
