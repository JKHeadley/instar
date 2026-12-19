# Side-Effects Review — Group: the short run for test-and-document changes

**Version / slug:** `group-local-verify-short-run-tests-docs`

**Change class:** capability — ladder: not applicable: the Chief of Staff ruled on 18 Dec 2026 (51638f33) that the short run ships live with a switch to turn it off (monitoring.localVerify.shortRunTestsDocs, absent means on), after one non-author read, so there is no dark stage

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Short run for changes made only of tests and documents (Chief 51638f33) | local-verify-short-run-tests-docs.md | gfsrf3 on ec20b11a GREEN-FOCUSED: tests/unit/localVerify 124 files, 3410/3410 (Turns e634db82, receipt scr-gfsrf3-154c5ca8); carried from scr-gfsrf2-79b0f44e after the one-list-line diff check (Ops 35bf711f): 8 other unit files 115/115, integration 103/103, e2e 74/74; mock Pi 5/5 (scr-pi-gfsrf2-79b0f44e); types rc 0 (Turns 887f9bd3) |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main ec20b11a (v1.3.2257 plus #4781 and #4780), its only parent. The code is the screened c68c6989 change (src+tests patch-id 0e3798af on f552f299) merged onto ec20b11a; the only conflict is one line in src/localVerify/orchestrator.ts, resolved as below.
- **Orchestrator resolution:** the borrowed-helper condition keeps both guards, `!train` from #4780 and `!shortRunFiles` from this change: `if (!train && input.borrowed && input.kind !== 'main' && !shortRunFiles && seams.borrowedProxy && !editsCheckFixtures(changedForIsolation))`. A short run can never be a train run: a train is bound only when `input.stackReviewBaseSha` is set (orchestrator.ts, the `bound()` check), and the short run starts only when it is absent (`input.shortRun === 'on' && input.kind !== 'main' && !input.stackReviewBaseSha`).

## Self-action
none: the selection runs once per verify and never retries or repeats

## Signal vs authority
No authority added: a short pass merges like a pass and is never credited as a full run.

## Multi-machine posture
A verifier change: it needs the paired installation, the Studio first and then the peers.

## Rollback cost
Turn the switch off, or revert and install the revert the paired way. Nothing is stored that needs repair.

## Seen before

- **Searched:** the Local Verify records for runs that pick a subset of tests
- **Found:** 2026-11-18 (local-verify-focused-preflight), a five-file focused run before the full run, never switched on; 2026-11-19 (local-verify-likely-failing-first), likely-failing files run first inside the full run; 2026-12-04 (local-verify-rule-tests-first), rule tests run first
- **Differs:** those reorder or front-load a full run; this replaces the full PR run with a selection, only for changes made of tests and documents, and the full run of main after landing stays

## Second-pass review

**Reviewer:** Small Failures (non-author), 18 Dec 2026. HOLD on ee266d99 (8ce7c4e0), both harms fixed in 82e7dd0f; CONCUR (5331763d). Scaling (a7f9b02d): shares files with the scheduler build, lands after the ordered stack; short evidence is never a whole-run reference.
