# Side-Effects Review — one retry for a current-main hand-off that failed on a read

**Version / slug:** `handoff-read-retry`

**Change class:** correction — corrects: observed: on 12 Dec 2026 #4661, verified green on current main, was refused by the watcher as `stacked-base-unreadable` (00:19:54 PT, acted false) after a GitHub read failed; settings recovered 82 s later and the green waited for an ordinary watcher pass that could not see it — surface: GreenPrAutoMerger exact hand-off reads, LocalVerifyService merge hand-off finish and preparation, wireMergeLine status gate, StatusReconciler pass

## Summary of the change

- `src/monitoring/GreenPrAutoMerger.ts`: a hand-off target may name its proof (`proof: 'current-base' | 'stacked'`). For a current-base proof the exact reads are labeled on their own by the new pure `currentBaseHandoffRefusal`: a thrown PR read stays `handoff-read-failed`; a verified absent or ineligible PR (the reader's `null`) is `current-base-pr-absent`; a malformed row is `current-base-pr-unreadable`; a PR not on main is `current-base-pr-not-main`; a failed or thrown live main read is `current-base-main-unreadable`; a different main is `current-base-moved`. After the reads the floor is read again; a floor that fell to actions while the reads were awaited answers `floor-actions`. The act-time main check and a thrown act-time PR re-read keep the same names, still before any spawn. A stacked or unlabeled proof keeps every old answer byte for byte.
- `src/localVerify/localVerifyWiring.ts`: the merge line passes the proof kind explicitly. On a current-base proof, a non-success status or a `floor-actions` answer while the status loop reports the local floor held ONLY by `settings-unreadable` becomes `handoff-held:settings-unreadable`; every other hold keeps `status-*` / `floor-actions`.
- `src/localVerify/StatusReconciler.ts`: `localHoldReason()` for the merge line, and a wake: after a successful pass (and after a successful `success` post) with settings readable and no local-floor hold, each head with a success status (dry-run: success projection) calls `service.onStatusReconciled(head, readsStartedAt)`.
- `src/localVerify/handoffReadRetry.ts` (new): the retryable set (`handoff-read-failed`, `current-base-pr-unreadable`, `current-base-main-unreadable`, `handoff-held:settings-unreadable`) and a bounded in-memory store (16 entries, 10-minute lifetime, audited expiry and eviction, `take()` coalesces).
- `src/localVerify/LocalVerifyService.ts`: the pre-hand-off recheck answers `current-base-main-unreadable` for an unreadable main when every other pin holds (it used to say `refused:main-base-moved` and request a new verification). Preparation returns `unreadableMain` for a failed first or stability read of live main (it used to fall to stale-base and request a new verification). `current-base-moved` follows the existing stale-base policy. A retryable outcome on a current-base proof releases the hold and keeps the green, sharing `transientHandoffRetried` (one extra attempt per PR/head across causes). `onStatusReconciled` wakes only entries armed no later than the pass's reads began; it invalidates on stop, lease change, a newer or replaced record, or a changed verifier/policy, defers (audited once per reason) while a normal gate is closed, then re-offers through `offerMerge`, so the base, lease, health, status and every watcher and safe-merge gate are proven again. `mergeLine().readRetries` shows what waits.
- **r1 corrections (Chief f86afa3e):**
  - The retry no longer waits while a verify is running, starting or being dispatched (the ordinary hand-off never did). A competing merge hold, queue or verifier hold, unhealthy main, operator hold, restore or a switched-off line still defers it. The running check is never cancelled or delayed.
  - Ownership loss is told apart from movement in both main reads. If the hold, lease or service goes away during the initial or stability read, preparation returns `ownershipLost` (`merge-handoff-ownership-lost`, no fresh verify, no retry, only its own hold released). The pre-hand-off recheck answers `current-base-ownership-lost` (neither repaired nor retried). Only a different valid main answers `refused:main-base-moved` and is repaired. The same main with a changed health or credit generation answers `current-base-pins-changed`, which is retryable. The never-produced `refused:main-base-unreadable` is no longer in the repair list.
  - Endings are visible. Expiry, eviction, invalidation and exhaustion are counted in `mergeLine.readRetryEnded`, and every ending audit carries `outcome: left-for-watcher`, `dependsOn: complete-watcher-paging` and `budgetSpent: true`. Arming spends the budget, even if the entry is later invalidated or expires.
  - The wiring samples the settings-hold reason before and after each asynchronous read. A recovery during the await is still the transient hold. A last sample naming another hold, a posted failure, and review or policy refusals keep their own answers.
  - Spec `docs/specs/local-verify-handoff-read-retry.md` (draft: not converged, not approved), linked from the r1 trace.
- **r2 corrections (Chief 4e014ba9, Turns 08468f13; Mini screen 908 had three unit failures):**
  - Ownership is sampled after the final await, immediately before acting, never before it. The pre-hand-off recheck used to read the lease before awaiting main, so an epoch or holder replaced during that read was missed. One helper (`handoffOwnershipLost`) now requires a running service, this hand-off's own hold, and the same lease holder and epoch. Lost ownership wins over an unreadable, unchanged or moved main: no watcher call, no retry, no new verify, no repair, and no other owner's hold released.
  - Preparation checks ownership after the first main read too, so a moved first read under a replaced lease no longer reaches the stacked proof or the stale-base repair. The hand-off's answer is re-sampled once more after preparation settles, and a proof-read error under lost ownership no longer requests a repair.
  - The stacked hand-off read the lease before its main read and did not check the hold or the stop. It now samples all of them after the read and answers `stacked-ownership-lost` (no merge, no stacked repair). With ownership intact the stacked policy is unchanged: a moved main is `refused:stacked-base-moved` and requests the stacked repair.
  - Tests: the moved-main replay now moves authoritative main and the PR view together and proves exactly one replacement verify on the new main, plus an unchanged-main control that spawns nothing. The unreadable-main case left the stacked "proven stale" table for its own test, which waits for `merge-handoff-main-base-unreadable` and the retry, and proves one bounded recovery under real reconciliation.
- Awareness entry `local-verify-handoff-read-retry.md`; tests: 2 new unit files, additions to the wiring, reconciler, HTTP integration and lifecycle tests.

Harm prevented: a green verified on current main is thrown away by one transient read and either waits on an ordinary pass that cannot see it or, on the service side, spends a full new test run on a read error.

## Decision points
- **Never retried:** ownership loss (`current-base-ownership-lost`, `merge-handoff-ownership-lost`), a timeout, a thrown hand-off (`error:handoff`), any outcome after a spawn, every `refused:*`, a verified absent or ineligible PR, a moved base, any policy hold (code owners, review, held, other floor holds), and late answers after the hold timed out (the late path returns before classification).
- **Wake is level-triggered:** each successful pass whose reads began after the failure wakes the entry, so a recovery racing the failure waits one pass at most. A pass that read before the failure never wakes it.
- **Stacked semantics:** a preparation-stage failure keeps the caller's `requireCurrentBase`, so a re-offer may still take the stacked path; a failure after a current-base proof existed re-offers with current-base required.
- **No public surface:** no route, no override, no global tick. Restart drops every entry (in memory only) and the budget with it.

## Self-action
bounded self-action: one re-offer per PR/head across causes, at most 16 waiting, each for at most 10 minutes; triggered only by a status pass that itself is lease-gated.

## Signal vs authority
The wake is a signal only. Authority stays with the existing hand-off: fresh current-base proof, the status read-back in the merge line, the watcher's gates and safe-merge.

## Multi-machine posture
Coordinator only (the lease holder runs the status loop and the merge line). Peers never arm or fire. A lease change invalidates a kept green.

## Rollback cost
Revert the commit. Nothing is persisted.

## Risks
- Peer trust of the kept record is re-proven through the record index (`getRecord` identity) and safe-merge's act-time record read, not by re-verifying the peer signature in the service.
- After the one retry fails again or the entry ends (expired, evicted, invalidated), the green is left for the ordinary watcher, which can only list it once complete watcher paging lands. The ending is counted and names that dependency. No new verification is requested for a read failure, by design.
- `current-base-moved` reported by the watcher now requests a fresh verification (the stale-base policy); before, the same case reported as `stacked-base-moved` requested nothing.
- r1: a re-offer can now open a merge hold while a verify runs. The running check is untouched, and the next start waits behind the hold, as with any ordinary hand-off. A retry fired during a long main confirmation merges on a main that the confirmation has not finished checking. The ordinary hand-off of a peer green has always done the same, and the main-health gate still defers it once main is not healthy.
- r1: `current-base-pins-changed` (same main, but the health or credit generation changed at the recheck) used to request a fresh verification and now uses the one budgeted retry.
- r1: ownership loss during a main read asks for nothing. If no one else re-offers the green, it is left for the ordinary watcher.
- r2: a stacked hand-off whose lease epoch or holder changed while main was read used to request the stacked repair; it now requests nothing (`stacked-ownership-lost`). The new lease holder's own watcher pass must find that green.
- r2: the stacked-start proof (`stackMergedProof`) was inspected and already samples hold, stop and lease after its final read; it is unchanged.

## Seen before

Searched: leaseState() before await in startMergeHandoff and prepareMainBaseHandoff (r2, 13 Dec 2026) | verify-starting-or-running | ownershipLost | readRetryEnded (r1, 13 Dec 2026) | stacked-base-unreadable | merge-handoff-retry-scheduled | transientHandoffRetried | strandedGreens | healthDeclinedGreens | refused:main-base-moved (merger, service and wiring source; strandedGreenReoffer and mergeLineWiring tests)
Found: the CI-context retry (`refused:contexts-unverifiable`, one retry after 30 s per PR/head), the stranded status re-offer (#4526, 10 Dec 2026, re-offered when main turns green) and the health-declined greens (re-offered when main is healthy again)
Differs: those wait on a timer or a main-health change. A failed settings or main read changes neither, so the green waited for an ordinary pass. This retry waits on the one signal that proves the reads recovered, a successful status reconciliation of that head, shares the CI-context budget, and fixes the mislabels that sent read failures to a new test run.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, non-author review of handoff-read-retry: source read on 2df9b470 (13 Dec 02:06), re-read on e025f890 (02:33), r3 b59b242b (02:40) and r4 0b650ee5 (03:10, CONCUR for screening). Covers the post-await ownership sampling on the current and stacked paths, displaced-hold cases, the settings-hold sampling, unreadable vs moved main, the shared retry budget, and expiry left to the watcher. Concur.
