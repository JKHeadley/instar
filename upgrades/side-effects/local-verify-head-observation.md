# Verification Head Observation

**Change class:** capability — ladder: not applicable: the coordinator records an optional first-observed time that no run, hold or merge decision reads.
**Side effects:** The coordinator stores the time it first saw each pull request revision in a small local file per pull request, and verification records carry that optional time.

## Summary of the change
The coordinator stores the first time it sees each GitHub pull request revision and carries that observation through queue admission to the recorded verdict.

## Seen before

- Searched: I checked the history of LocalVerifyService.ts for the coordinator's GitHub reads during stacked verification and stale preview checks.
- Found: 2026-12-13, #4665 (099d82ea). The coordinator reads the current revision again when reconsidering a stale preview and when checking a dependent pull request. Those reads establish whether the proof is valid.
- Differs: The coordinator now also records when it first sees each revision and keeps that time through admission and the verdict. A missing observation leaves the elapsed time unknown. The proof rules stay the same.

## Decision-point inventory
The watcher and the coordinator's GitHub reads supply the observation. An admission may copy it only for the same pull request and revision. A verdict omits a timestamp later than its finish.

## 1. Over-block
An observation read or write failure is audited as `head-observation-unavailable` with the PR and head. Verification still proceeds, and the record has no time (unknown elapsed time), so storage never decides a run, hold or merge.

## 2. Under-block
Missing timestamps carry no permission to run, approve, skip, or merge work.

## 3. Level-of-abstraction fit
One coordinator-owned observation store serves both discovery paths. The separate stability clock continues to serve its existing purpose.

## 4. Signal vs authority compliance
The timestamp is evidence for reporting. The verifier still owns its verdict.

## 4b. Judgment-point check
Existing admission limits, eligibility tests, human holds and merger checks keep their existing authority.

## 5. Interactions
A revision can disappear from the watcher's bounded listing and return. Its observation survives on disk. Replacement heads have independent clocks. A copied verification result uses the requesting pull request's own clock.

## 6. External surfaces
Admission events, queued entries and verdicts may expose firstObservedAt as Unix milliseconds. Older records remain readable. No new endpoint is required.

## 6b. Operator-surface quality
The measure starts at the coordinator's observation and ends at the recorded verdict. Polling introduces a delay between publication and first sighting. A missing timestamp means the elapsed time is unknown.

## 7. Multi-machine posture
Each coordinator owns its local observations. Worker clocks do not supply the publication signal. Atomically replaced per-PR files grow with the number of distinct revisions of that PR. The in-memory index has a cap.

## 8. Rollback cost
A revert stops new observation writes. The previous verifier can ignore the optional fields. The observations can be retained for later reporting.

## Conclusion
This affects measurement and preserves the verification decision path.

## Earlier review
Independent source review raised interrupted writes and restore paths. Atomic replacement and coordinator-side observation on restore resolved both findings. The reviewer concurred after inspecting the corrections.

## Evidence pointers
The focused tests cover the watcher, service, HTTP records and production lifecycle. TypeScript compilation passed. The focused check used one worker, with the limiter reporting dry-run WOULD-BLOCK.

## Class-Closure Declaration
Observational change only. Correctness is bounded by sighting on the active coordinator and by the observation surviving on its storage.

## Rebuild on current main (2026-12-13)
Rebuilt from PR #3774 head e87db01e onto a main that added stacked starts, borrowed helpers and signed peer imports. `complete()` keeps its newer parameters; the observation is a new trailing parameter. A signed peer import is not stamped: the signed-import proof requires the journal line to be the exact signed record, so peer verdicts carry no `firstObservedAt` (the original PR stamped them). Stacked-promotion records are also not stamped. Both stay outside the measurement, as records without a time already do. A derived copy now clears any time copied from the source PR's record. The queue snapshot keeps the stacked entry's pinned base while also carrying the observation.

## Revision r1 (2026-12-13)
Review of c80cd007 found coordinator reads that saw a head without recording it: the merge-conflict sweep and stacked admission could see a revision before ordinary admission, so ordinary admission could report a later first time. Those reads, the stacked pin check and the stacked proof now go through the same observation reader. A stacked queue entry now carries the dependent head's first time, so the durable queue keeps it across a restart, and a fallback ordinary verify reads the same stored time. `complete()` now skips the observation step for a stacked promotion as well as a signed import, so neither record is changed. The excluded reads and records are listed in the spec. Peer-only reads stay excluded.

## Revision r2 (2026-12-13)
Review of 776757e1 found the stacked fallback test's record finished at the fixture default (10:40 UTC) while the first sighting was at noon, so `complete()` rightly dropped the time and the assertion contradicted production. The fallback record now finishes on the advanced test clock, and the test also checks that the saved queue entry is the dependent head and that the kept record is the fallback's (live main base). The production guard that drops a time later than the finish and its negative case are unchanged.
The release precheck refused the storage catch in `src/localVerify/firstHeadObservation.ts`. The catch already audits `head-observation-unavailable`; it now carries the established `@silent-fallback-ok` annotation stating why a missing time is safe (audited, and no decision reads it). New tests: `tests/unit/localVerify/firstHeadObservation.test.ts` (unparseable, non-object and invalid-time files, and an unreadable path: no time, one audit row, file untouched, failure not cached), and a service test that a head with unreadable storage is still admitted with no time and an audit row. No baseline was raised and the verification path is unchanged.

## Revision r3 (2026-12-13)
Rebased the reviewed trial d7d8945c from main 62c15b6d onto main 099d82ea (#4664 durable waiting list, #4665 stale-preview proof and watcher paging). The only conflict was in `tests/unit/green-pr-local-floor.test.ts`, where both sides added a describe block at the same place. Both are kept whole: main's verify-request budget tests, then this change's 'first observed GitHub head' test. The automatic merges in `LocalVerifyService.ts`, `operatorQueue.ts` and `GreenPrAutoMerger.ts` produced the same added and removed source lines as d7d8945c. The persisted queue entry and the restored entry still carry `firstObservedAt` through main's durable waiting list. Signed imports and stacked promotions are still not stamped.
Screen 914 held d7d8945c because the merge-conflict sweep test checked the signal right after `settle()`. `settle()` drains `pendingMainWork`, but the waiting-list conflict check runs apart from it so that it never blocks dispatch, and its PR read can still be in flight. The test now waits for that exact signal with `vi.waitFor` before it moves the fake clock and changes the view. The later `firstObservedAt` assertion is unchanged. No sleep was added and production scheduling is unchanged.
Behaviour noted, not changed: #4665 added two re-reads of a head that main's code makes directly, not through `readCoordinatorPr` (the stale-preview re-offer check and the stacked-start proof's dependent re-read). Both re-read a head the coordinator already saw at admission, so no first sighting is lost in practice. Routing them through the observation reader would be a production change and is left to review.

## Revision r4 (2026-12-13)
Review of db5cbc81 found that the two re-reads #4665 added could be the first sighting of a moved head: the stale-preview re-offer check (`record.pr`) and the stacked proof's re-read of the dependent after the calculation (`intent.pr`). Both now call `readCoordinatorPr` instead of the GitHub reader directly. Their catches, refusals and comparisons are unchanged, so a moved head still gives no proof, and production scheduling, verifier policy and merge eligibility are unchanged. This resolves the r3 note above. Peer-only reads stay excluded and signed records stay exact.
Two tests in `tests/unit/localVerify/stalePreviewStacked.test.ts` cover the change, one per read. In each, the dependent head moves during the calculation. The test records the clock at the first GitHub read of the moved head and advances it a minute. It then checks that the proof still fails, that the stored observation equals the read time, and that a later observation of the same head (the call `request()` makes at admission) returns that first time. The `vi.waitFor` fix from r3 is kept. The merge-authority spec now names both reads.

## Revision r5 (2026-12-13)
Review of b654224d found the r4 test fixture one minute off. The mock GitHub reader stored the clock at the first read of the moved head and then advanced it before returning, but `readCoordinatorPr` calls `observeGithubHead` with `this.now()` only after that return, so the stored observation was a minute later than the time the tests expected. The fixture now only records the clock and no longer advances it. Each test keeps its own 60 second advance after checking the stored observation, and then checks that a later observation of the same head returns the first time. The test names and comment now describe that call as a later observation, not a full admission. All original assertions and the proof failure checks are kept. No production, spec or policy file changed.

## Earlier review

**Historical (r2, base 62c15b6d):** the review below concurred on 0d1cc2db and the reviewed trial d7d8945c before the r3 rebase. It does not cover r3, r4 or r5. A non-author review of r5 is still to be recorded.

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 0d1cc2db. The fallback verdict now finishes on the advanced fixture clock. The test checks the saved dependent and the live base. The later-than-finish guard remains. Unreadable observation storage emits an audit event and does not prevent admission. The added tests cover corrupt data and a failed read. Signed imports and provisional results keep their original bytes. Runtime checks remain pending.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 1bb3bccd. The two coordinator reads record moved heads before rejecting the old proof. The original comparisons and refusal paths are unchanged. The observer clock stays fixed until the stored value is checked. The later observation repeats after a minute. The conflict sweep now waits for the signal. Both watcher test groups survived the rebase. Signed imports and stacked promotions retain their exact records. Runtime checks remain pending.
