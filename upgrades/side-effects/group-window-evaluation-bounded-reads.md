# Side-Effects Review — Group: a window evaluation reads its state a bounded number of times

**Version / slug:** `group-window-evaluation-bounded-reads`

**Change class:** correction — corrects: observed: one window lifecycle tick read every driver file once per duty and the whole ledger once per evidence record, so a single test took 141 to 307 seconds — surface: the number of times each state file is read in a window lifecycle evaluation no longer grows with the number of duties and evidence records

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/core/WindowLifecycleObligationLedger.ts, src/server/routes.ts and the cadence proof test | window-evaluation-bounded-reads.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design, as before.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of WindowLifecycleObligationLedger.ts and the comments on `runtimeRegistry` and `evidenceAuthority` in routes.ts
- **Found:** none found with a date. A comment in `runtimeRegistry` says that reading the ledger again per duty "was the dominant cost of cadence ticks" and was removed there
- **Differs:** that fix kept the driver files live on every resolve and did not touch the evidence checker, which still loaded the ledger for every record; this one covers both

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
