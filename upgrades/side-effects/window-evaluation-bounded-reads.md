# Side-Effects Review — a window evaluation reads its state a bounded number of times

**Version / slug:** `window-evaluation-bounded-reads`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: one window lifecycle tick read every driver file once per duty and the whole ledger once per evidence record, so a single test took 141 to 307 seconds — surface: the number of times each state file is read in a window lifecycle evaluation no longer grows with the number of duties and evidence records
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: a revert undoes it, there is no new setting, and nothing stored changes shape.

An evaluation goes through every duty of a window. For each duty it took the whole executor snapshot again, reading one driver file per commitment. For each evidence record it loaded and checked the whole ledger again, and read and parsed the whole local message store. Each checker now reads them one time and shares the result.

One tick still builds three registries (filing machine evidence, the evaluation, the evidence checker). Each takes at most one snapshot, and a snapshot reads one driver file per commitment. So a tick reads a file a few times, and that number does not depend on how many duties or records there are.

**Measured:** Profile of window-lifecycle-production-wiring.test.ts (Studio, 2026-12-20, its first 144 busy seconds): 68% went into taking the executor snapshot again for every duty, nearly all of it reading driver files, and 19% into loading the ledger again for every evidence record. With the change the test took 6.17 s on the M5, against 140.64 s without it, one run each.

**Not measured:** the effect on a live server.

## Decision-point inventory

None added or changed. Every check runs on every record as before; only where its data comes from changes.

## 1. Over-block

None expected. A failed read is not kept: the next record tries again, as before.

## 2. Under-block

**A change by another process in the middle of an evaluation** is seen by the next evaluation and not by the rest of this one. An evaluation is synchronous, so this process cannot change anything in between. An older comment asked for sessions, commitments and driver state to stay live on every resolve; they are now live per registry. A test changes a driver file and a stored message and expects the very next tick to see each.

## 3. Level-of-abstraction fit

The sharing sits where the server builds the two checkers, one per evaluation. `ProductionMessageEvidenceAuthority` and `ProductionRuntimeRegistry` keep reading afresh on each call unless a caller hands them a shared reading, and their unit tests are unchanged.

## 4. Signal vs authority compliance

No authority change. The checkers still earn every verdict from the stores and never from what a caller says.

## 5. Interactions

- **How long a checker lives.** Every call site builds a new one for one evaluation or one record. None is kept.
- **Shared objects.** The registry hands out a copy of the matching row, as before. The shared ledger and message rows are only read.
- **The message store** is read once per evidence checker where it was read per record. On the Studio that file is 37.7 MB.

## 6. External surfaces

None. Same routes, same answers.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design, as before: the ledger, the driver files and the message store belong to the machine that runs the window.

## Self-action

unbounded-self-action: none; no new controller, loop or timer.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of WindowLifecycleObligationLedger.ts and the comments on `runtimeRegistry` and `evidenceAuthority` in routes.ts
- **Found:** none found with a date. A comment in `runtimeRegistry` says that reading the ledger again per duty "was the dominant cost of cadence ticks" and was removed there
- **Differs:** that fix kept the driver files live on every resolve and did not touch the evidence checker, which still loaded the ledger for every record; this one covers both

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
