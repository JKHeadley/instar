# Side-Effects Review — a passed run survives a release that is seconds old

**Version / slug:** `pass-kept-across-a-fresh-release`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: a pull request passed its full run and was sent back for a second one because a release had reached main seven seconds earlier — surface: the hand-off checks such a release again for up to a minute before it asks for a new run, and writes down why each check refused
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one bounded retry in the merge hand-off, undone by a revert.

**What happened:** on 20 December #4853 passed on main at 85bb8270. Release v1.3.2287 had moved main seven seconds before. The hand-off has a rule that keeps a pass across a release. It refused without a line in the log, and a second full run was queued.

**What changes:** a refusal that GitHub may soon answer differently is checked again after 3, 7, 15 and 25 seconds, each time from a fresh read of main. These are: a commit on main that cannot be read, a commit named as a release that is not certified, and a pull request that cannot be read or whose merge is undecided. Every refusal before the proof now writes one line with its stage and reason.

**Not known:** which of these refused #4853. The old code did not say. The new line will.

**Evidence:** The old and the new hand-off were run side by side with a fake clock. When the release could not be read, was not certified yet, or GitHub had not decided the merge, and the next answer was good, the old code asked for a new full run and the new code kept the pass after one 3 s wait. An ordinary commit, a conflict and a changed head went straight to a new run in both. The tests of this hand-off, six of them new, were run by hand with a small stand-in for the test runner: 13 of 13 passed.

**Not run yet:** the test files in the real test runner.

## Decision-point inventory

- **Whether a refusal is checked again** — invariant; basis: enumerable-domain; evidence: the refusals are a fixed list in matchesReleasePreview, and only a failed or undecided read is on the retry side.
- What counts as proof is unchanged.

## 1. Over-block

A pull request with a real conflict is read as undecided, because the reader returns the same empty answer for both. It now waits up to 50 s before its new run.

## 2. Under-block

**A pass must never land on a main it was not tested for.** Each retry runs the whole proof again and takes nothing from the failed try. A commit that only carries a release name is never credited; the name only decides whether to look again. After the waits, the second read of main and the health check run as before.

## 3. Level-of-abstraction fit

The retry sits in prepareMainBaseHandoff, because main has to be read again after each wait and that is where main is read.

## 4. Signal vs authority compliance

No authority change. The proof, the merge hold, the lease and the merger's own gates decide as before.

## 5. Interactions

- **The merge hold** lasts up to 50 s of waits longer, plus the reads. A second pass that arrives in that time is sent for a new run, as it already is during any merge.
- **Lost hold, lease or service during a wait:** nothing is merged and no new run is asked for.
- **Main read as unreadable, or as the old base, after a wait:** the pass is kept by the existing read retry.
- **Other users of the release walk** read only whether it succeeded, so the new reason changes nothing for them.

## 6. External surfaces

Two new log events: merge-handoff-release-refused and merge-handoff-release-recheck. At most four more rounds of GitHub reads for one hand-off.

## 7. Multi-machine posture (Cross-Machine Coherence)

Only the machine that holds the merge lease hands off a pass, as before. The wait keeps no state on disk.

## Self-action

Bounded: at most four waits in one hand-off, none started once the hand-off is a minute old. No new timer outlives the hand-off.

## 8. Rollback cost

Revert the commit. No setting or stored data changes.

## Seen before

- **Searched:** the history of releaseChain.ts, releaseDelta.ts, handoffReadRetry.ts and the hand-off in LocalVerifyService.ts
- **Found:** 2026-12-18 #4757 and #4766, 2026-12-19 #4775 (a pass is kept across certified releases); 2026-12-13 #4666 and 2026-12-14 #4712 (a pass whose main or pull request read failed is offered again); 2026-12-19 #4817 (a pass the merger was not ready for is offered again)
- **Differs:** those cover a release that can already be certified, and failures outside this proof; none covers a proof that fails because GitHub cannot answer yet about a release that is seconds old

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
