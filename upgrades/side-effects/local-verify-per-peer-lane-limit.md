# Side-Effects Review — Local Verify per-peer lane limits + processor-idle busy reading (CMT-2085)

**Version / slug:** `local-verify-per-peer-lane-limit`
**Date:** `2026-11-29`
**Author:** `echo (Scaling the Test Line, topic 145097)`
**Second-pass reviewer:** `independent reviewer subagent (response appended)`

Tier 2. Spec: `docs/specs/local-verify-per-peer-lane-limit.md`, converged at round 6 (codex cross-model) and approved. The build amendments are listed in the spec. ELI16: `docs/specs/local-verify-per-peer-lane-limit.eli16.md`. Owner review: Throughput (coordinator owner). Composition check: Pipeline Strategy, whose `takesWorkWhenBusy` change (#4144, merged as a5438a7c3) this change builds on, with their five composition points honoured (message c37752f7). CMT-2082 (#4142, open at 16:14 PT) adds the stale-but-admitting reading at the same seam. Either may merge first; the second rebases, and that rebase must apply the stale-but-admitting reading before `machine-offline` is chosen.

## Summary of the change

1. **D1, per-peer deadline scale.**
   - `src/localVerify/peerDeadlineScale.ts` (new):
     - `scaledPeerLimits(scale)` is linear over [1, 2]. It scales lanes, buildLint, npmCi, totalActive and the peer run bound. It does not scale fetch or git.
     - `peerAttemptHoldUntil` = sentAt + bound + 5 min + 60 s.
     - Also: `carrierScale`, `sameEffectiveLimits`.
   - Carriers:
     - `PeerTarget.deadlineScale` and `busyLoadPerCore`, parsed in `parsePeers`. Out of range is ignored, named in `ignoredFields`, and audited once per value as `peer-config-ignored` from `configuredPeers()`.
     - `RemoteMarker.deadlineScale` and `doneObservedAt`, validated in `isRemoteMarker`.
     - `PeerRunRequest.deadlineScale`, already allowlisted in `parsePeerRunRequest`: [1, 2] only, and 1 only for main kinds.
     - `QueueEntry.peerDeadlineScale` and `peerState.current.deadlineScale`. A restored out-of-range value is dropped.
     - `VerifyRunInput.deadlineScale` plus the scaled `deadlines` on a peer PR input.
   - Coordinator reads:
     - `remoteRunBoundMs(m)` at every run-bound read.
     - A scaled attempt is never restart-through eligible on either side: the coordinator's lease-change decision (`markerEpochDecision`) and the import's adoption check treat the switch as off for it, so a lease change abandons it (`lease-changed:disabled`), and neither side's progress judge runs for it. Its scaled bound is its single deadline.
     - A scaled peer is never offered main and never chosen as arbiter.
     - A scaled peer gets nothing while the restart pause is on: an early per-peer check after the status read, and a final one at the reservation.
   - Holds:
     - Each hold-file entry and in-process hold carries `holdUntil`.
     - Both readers (`restartHolds` and `PlannedRestartVerifyGuard`) honour `min(holdUntil ?? sentAt+61 min, sentAt+126 min)` through `peerEntryHoldBound`.
     - `auditPeerHolds` reads the same value.
   - Receipt grace: `missing-trial-receipt` fires only after `max(sentAt + bound, doneObservedAt + 5 min)`. `doneObservedAt` is persisted.
   - Import:
     - The orchestrator writes `record.effectiveLimits` (its resolved deadlines) on a scaled peer record. The peer's synthetic-error record writes the same derivation.
     - After the signature check, `peerRecordScaleRefusal` compares the record with `scaledPeerLimits(marker scale)`. A mismatch is audited as `peer-record-scale-mismatch`, abandoned with `failure: false` (retry, no breaker) and never imported.
     - Arbitration requires scale 1 limits in its shape check. An expired arbitration sends `cancel`.
   - Surfaces:
     - `peersInfo` rows carry `deadlineScale` (configured and reserved) and `busyLoadPerCore`.
     - The record status line reads `held to 2.0× limits` only when the record carries them.
     - Awareness entry and finished ladder entry `localVerify.perPeerLaneLimit`.
2. **D2, the processor-idle reading.**
   - `machineLoadReport` adds `cpuIdlePctWindow`: the minimum of the last 3 samples, sent only with at least 2 non-null samples, and clamped on receive.
   - `peerBusyReading` and the `HeavyFitOptions { busyRule: 'cpu-first', loadThreshold }` fifth argument of `heavyFit`:
     - Saturated or impaired gives `machine-saturated`.
     - Otherwise, with a fresh window, it is `machine-busy-cpu` when window − (pending×0.5 + extra)×100 < 20.
     - Otherwise the load average at `busyLoadPerCore ?? 1.0`.
   - Only the server's peer-fit seam passes the option. `peerFit(machineId, peer?)` gains the parsed entry as an optional second argument.
3. **D2b, composition with Pipeline's opt-in.**
   - `PEER_BUSY_OVERRIDABLE` = machine-busy, machine-busy-cpu, load-unknown. `machine-saturated`, memory pressure, size and pool membership are never overridden.
   - An opted-in busy peer sorts last, takes pull requests only, and its turn ends with `skip-peer` when it has nothing.
   - The full per-peer fit is re-run at the reservation. A peer now ineligible, or opt-in-admitted for a `main` entry, is skipped and audited `skipped-at-reserve`.
   - `optedInWithoutRoom`: an opted-in peer is an arbiter only when its fit admits it outright, read at selection and again just before sending.
   - One audit row, `peer-fit-decision` (decision `admitted-busy-optin` or `skipped-at-reserve`), carries the seam's reading: idle window, load per core, charge and threshold. A skip keeps `peer-skipped-resource` and now adds `decision: 'skipped'` and the reading.

Files: `src/localVerify/{peerDeadlineScale,peer,LocalVerifyService,localVerifyWiring,orchestrator,record}.ts`, `src/core/{PlannedRestartVerifyGuard,machineLoadReport,machineResourceProfile}.ts`, `src/commands/server.ts` (the seam), `src/data/feature-ladders.json`, `src/data/awareness/{local-verify-per-peer-lane-limit,verify-peer-takes-work-when-busy}.md`. Tests:
- unit `local-verify-peer-deadline-scale` (new)
- `peerVerifier` (new describe block for the scaled peer, Pipeline's opt-in tests, machine-busy-cpu, saturated, skipped-at-reserve, and the hold-bound updates)
- `planned-restart-verify-guard`
- integration `local-verify-peer-routes` (scale 2 reaches the child with the same policy hash; 3 is a 400)
- e2e `local-verify-per-peer-lane-limit-lifecycle` (new)

## Decision-point inventory

- **Peer offer admission at the Local Verify seam.** Modified, deterministic. The busy test changes from load average to the windowed processor idle; saturated or impaired now has its own reason; Pipeline's opt-in overrides only the three busy and unknown reasons.
- **Scaled-attempt run bound and restart-through eligibility.** Modified, deterministic. A scaled attempt ends at its scaled bound, with no progress judgment.
- **Restart hold bound.** Modified, deterministic: per attempt, capped at 126 min.
- **Import acceptance.** Modified: one more refusal, a limits mismatch, as a failed attempt without the breaker.
- Classification (as in the spec's Decision points touched): all are invariants with stated bounds. None holds new authority beyond refusing or ending a verify attempt, which is the existing authority.

## 1. Over-block

- A scaled peer is offered no main, no arbitration and nothing during a restart pause. That costs it throughput by design: a long main run on a slow machine would hold the merge line.
- The idle reading can call a machine busy while its load average is low (a single CPU-bound process on few cores). That is correct: such a machine is busy.
- A peer on older code is refused as `verifier-mismatch` before any run is sent. A record without `effectiveLimits` is refused as `limits-missing` all the same.

## 2. Under-block

- Per-test timeouts (`testTimeout`) are not scaled. An overloaded slow machine can still turn slowness into fails, and only isolation re-runs clear them. This residual is named in the spec, and the trial watches it.
- The opt-in still admits on `load-unknown` (build amendment 1, at Pipeline's request). For an opted-in peer, an unmeasured machine can take a pull-request run. That is bounded by pull-requests-only and last-in-order.

## 3. Level-of-abstraction fit

- The scale lives on the peer entry and on each carrier, fixed at dispatch and never re-read from live config. The limits math lives in one pure module. The busy reading is one pure function in the module that defines freshness, behind an option only the seam passes. The opt-in composes in `fitPeers`, where Pipeline put it. No parallel mechanism.

## 4. Signal vs authority compliance

- No new authority. Every decision refuses or ends a verify attempt, or holds a restart for a bounded time, as before. The audit rows are signals. The `effectiveLimits` comparison is a consistency check between two machines on the same build, after the signature check.

## 4b. Judgment-point check

- All points are deterministic by design, as the spec classifies them. The idle line (20 points) and the charge are constants with tests.

## 5. Interactions

- Line Steward and journal readers of `peer-skipped-resource` keep the event name. The row gains `decision` and the reading fields.
- `PlannedRestartVerifyGuard` (the lifeline reader) runs on old code until its restart. An old reader ignores `holdUntil` and holds 61 min. The rollout order in the spec says the scale is set only after the lifeline has restarted onto this code.
- The unscaled hold goes from 61 to 66 min, adding the receipt grace. Two existing tests are updated deliberately to the per-attempt value.
- CMT-2082 (#4142) touches the same `heavyFit`. Its `staleAdmitting` option merges into the same `HeavyFitOptions` at rebase.

## 6. External surfaces

- `GET /local-verify` peer rows gain `deadlineScale` and `busyLoadPerCore`, and reserved rows gain `deadlineScale`.
- The peer-run request accepts `deadlineScale`.
- The signed record may carry `effectiveLimits`. It is covered by the existing signature over the whole record.
- New audit events: `peer-config-ignored`, `peer-record-scale-mismatch`, `peer-fit-decision`. The status line adds "held to N× limits" for scaled records.
- No route, migration or template change. The awareness entry is rebuilt into every agent's feature notes on update.

## 6b. Operator-surface quality

- The new reasons use the same vocabulary as the existing ones. The status line stays inside 140 characters.

## 6c. Delight the user

- No screen changes. The person sees a slow test machine finish checks instead of being cut off, and fewer "busy" skips while its processors are idle.

## 7. Multi-machine posture (Cross-Machine Coherence)

- Unified by construction. The scale is fixed on the coordinator at dispatch and travels with the signed request and record. Both sides validate it, and the coordinator compares it on import. The load window travels in the pool's load reports, as every reading does. Hold entries carry their own end, so either reader on the coordinator machine sees the same bound.

## 8. Rollback cost

- Remove `deadlineScale` from a peer entry, which returns that peer to today's limits for new attempts. Or revert the PR. No data migration. Restored markers and records with the new fields validate on old code as unknown extra fields, or are ignored.

## Class-Closure Declaration

- Every read of `PEER_LIMITS.maxRunMs`, `backstopMs` and `PEER_RESTART_HOLD_MS` in `LocalVerifyService.ts` was enumerated.
  - The coordinator run-bound reads go through `remoteRunBoundMs`.
  - The peer self-cancel goes through `remoteRunBoundMs(cur)`.
  - The hold reads go through `peerEntryHoldBound` / `peerAttemptHoldUntil`.
  - The arbitration expiry stays at the constant: an arbitration is scale 1 by rule.
  - `backstopMs` is read only inside `remoteAttemptEnds`. A scaled attempt never enters it: the run-bound paths short-circuit on the scale, and the lease-change path runs with the switch off for a scaled marker (second-pass finding, folded).
- Every caller of `heavyFit` / `heavyHeadroom` was enumerated: `PlacementExecutor.ts`, `agentSessionPlacement.ts`, `heavyWorkPlacement.ts` and the server peer seam. Only the seam passes an option.
- New self-triggered actions: the expired-arbitration cancel, which fires once at most per arbitration, under the existing controller. The audits are bounded per key.

## Second-pass review

**Round 1 (14:46 PT): Concern raised.**
- **Blocking.** With the restart-through switch on, a scaled marker could still be adopted, or held waiting, across a lease change. It was then judged against unscaled limits and the backstop.
- **Minors.** Tests were missing for: the pause refusal, arbitration skipping scaled peers, the expired-arbitration cancel, the run bound with the switch on, and receipt grace end to end. The opt-in awareness entry named the old audit event. One comment overstated the arbitration rule. The artifact made the same false claim.

**Folded:**
- `markerEpochDecision` and the import's `adoptionOn` now run with `enabled && carrierScale(m) === 1`.
- New tests: a scaled attempt abandons on a lease change with the switch on, with an unscaled control that adopts; a scaled peer gets nothing during the pause; with the switch on, a scaled run is kept past 60 minutes and ended at 120 with no progress judgement; arbitration never picks a scaled peer; an expired arbitration is cancelled.
- The awareness entry, the comment and the artifact are corrected.
- Not built, and recorded here: an end-to-end receipt-grace test across a restart. The pure deadline function is pinned, and the persisted `doneObservedAt` is a marker field that `isRemoteMarker` validates.

**Round 2 (14:49 PT, folded tree): Concur with the review.** The lease-change and import gates hold for scaled markers. The new tests each have a working unscaled control. The missing receipt-grace end-to-end test is accepted as a minor gap, recorded above.

**After round 2 (15:12 PT): owner condition found unmet.** Throughput accepted amendment 1 on condition that main and arbitration never go to a peer admitted only by its opt-in. Arbitration did: `startArbitration` never read the fit. Round 1 had raised this as a comment that overstated the rule, and the author corrected the comment instead of the code, so the "Folded" line above is wrong on that point. `busyOptInOnly` now excludes such a peer, with five test cases. Round 2's concurrence does not cover this change; a further read is required before commit.

**Round 3 (15:17 PT, fresh reader, no earlier context): Concur with the review.** It found nothing blocking. Both owner conditions hold on every path it traced: dispatch, reserve re-check, `startArbitration`, and the peer's refusal of a scale above 1 for main kinds. It raised eight minors; folded at 15:20:
- (1) The opt-in can still admit a stale saturated or memory-short report, because a stale report reads `load-unknown`. The `PeerTarget` comment and the awareness entry now say "on a fresh reading".
- (2) Each "never sent main" test now has a positive control.
- (3) New test: an opted-in peer that fits at the pick but reads busy at the reservation is not sent main.
- (4) Two spec claims were never built. The `restartHoldUntil` scaling is not built and unneeded, because its 180-minute ceiling already exceeds the 120-minute bound. The care-page wording has no row to attach to. Both spec lines are corrected.
- (5) The e2e header now states what that test does not prove: no signed record is imported there. The integration test does not check that the signed result carries the scale.
- (6) The ladder entry now points the trial and default rungs at CMT-2085.
- (8) The upgrade note's disk-inflation claim is labelled a belief.
- (7) Duplicate of (4).

Still not covered, recorded: receipt grace across a real restart, and `cpuIdlePctWindow` surviving the pool registry relay. None of the 15:20 edits has been run yet. They run in the 19:35 Laptop slot, before any commit.

**Round 4 (15:42 PT, fresh reader, read-only): Concern raised.**
- **Blocking.** `busyOptInOnly` excluded an opted-in peer from arbitration only for the three overridable reasons. A saturated, memory-short, out-of-pool or below-floor opted-in peer was therefore still an arbiter: the worse the reading, the more it was admitted. Throughput's second condition failed on that path. Round 3 missed it.
- **Folded (15:44):** the check is now `optedInWithoutRoom`, and an opted-in peer arbitrates only when its fit admits it outright. Four new reason rows. It is read again just before sending, with its own test and control. The reserve-time test now proves the re-check did the stopping. The server seam's `cpu-first` option is pinned. A misplaced comment, the stale-reading wording, the older-peer line above and five spec lines are corrected.
- **Not changed, recorded.** (3) was not changed in that fold; it is built below. (4) An unreadable fit keeps a peer at dispatch and reserve, main included: the existing rule. (7) No test fails if one of these alone is removed: the scale guard on the peer's self-cancel (tested below), either one of the two pause checks, the import `adoptionOn` guard, the limits check on an arbitration record, `windowedIdle` in the sampler's report, receipt grace in the service.

**Round 4, read of the fold (15:45 PT, same reviewer): Concur with the review.** Both owner conditions hold on dispatch, reserve and arbitration. Each new test was traced to fail when its behaviour is removed. Five wording minors, folded after that read: the offline-row line in the design, one comment, and three lines here. The staged traces predate this round and are regenerated before commit.

**After round 4 (15:56 PT): two owner requests built** (Throughput 806059a3).
- An unmeasured row that is not online, or whose last load report reached this router over 120 s ago, reads `machine-offline` at the seam. The opt-in never overrides it for a new offer. Its breaker can still open in the first two minutes of sleep (three failed status calls), as before this change. `MachinePoolRegistry` keeps `online` for its whole failover window (15 minutes by default), so an age is checked as well. The age is `loadReportReceivedAt`, not `routerReceivedAt`: a git-synced heartbeat file re-stamps the latter for up to an hour (found by the read of tree c8b1d66e). A live peer can read offline after about four missed 30 s pulls, until the next one succeeds. Without the seam option nothing changes. Tests cover both sides of the 120 s line, offline, missing and unreadable receipts, a re-stamped relayed row, and the service offering nothing.
- The peer's scaled self-cancel: a progressing scaled run with restart-through on is ended at 120 minutes with no judgement. Removing the guard alone fails it.

**Rebased onto main a5438a7c3 (16:11 PT, #4144 merged).** Every conflict was between #4144 and this branch's port of it; this branch's side held the merged lines plus CMT-2085's, so it was taken. The source and unit test files under Local Verify are unchanged from tree e3e99ccf. `server.ts` differs only by main's own nine lines. The audit event for an opt-in admission becomes `peer-fit-decision` / `admitted-busy-optin` in place of #4144's `peer-busy-allowed`.

The final staged tree is read by hash before commit; that verdict is recorded on the pull request, because writing it here would change the tree.

Nothing edited from 15:20 on has been run.

**After the push of e2a16da8a (19:42 PT): Pipeline's follow-up, at the Chief's direction.** Each row that carries a reading also carries the row's load verdict and the saturated signals on its latest sample (`loadReportSignals`, audit only, decides nothing). It shows how often a machine is refused as saturated while its processors are idle. One sample, not the two-of-three tally. Rows are still bounded per peer and reason, at most one per ten minutes.

**Throughput's owner read (19:42 PT): concur, with five items, built here.** (1) An opted-in peer whose fit cannot be read, at the pick or at the reservation, is offered pull requests only, never main. (2) A test that a report over 60 s old with idle 90 is not room. (3) Boundary tests. (4) #4144's ELI16 names the current event. Its release note shipped with 1.3.2162 under the old name, so it is left as released; this change's own note records the rename. (5) A malformed `deadlineScale` or `doneObservedAt` on a saved marker is dropped alone instead of dropping the marker: without its scale the attempt is judged unscaled, and a record that ran under a scale is refused on import; it may be ended at 60 minutes, which counts once against the peer's breaker, and its restart hold falls to 66 minutes.

**Round 5 (19:48 PT, fresh reader, tree 32d798c2): Concern raised.** The code held; one design sentence (amendment 5) was false after item 5. Corrected, with the minors: the unreadable-fit peer keeps its pull requests, signals are null beside a stale report, swap and session-boundary tests, two comments, one ELI16 paragraph. Left as is, recorded: no service test drives a dropped-scale marker through to the import refusal, and a finite far-future `doneObservedAt` still passes. The read of the corrected tree is recorded on the pull request.

**After the Studio run of 81d746d49 (29 Nov 23:41 PT, failed).** Two findings, folded on 30 Nov:
- The line's independent-review check did not accept either trace: the first names an older text of this file, and the second lists only that commit's files, not all six flagged ones. This file's reviewer line was also not in the form the check reads. One new trace covers every file of the change.
- `tests/e2e/confined-reroute-lifecycle.test.ts` timed out once. Of this change's files its import graph holds only `machineLoadReport.ts`, whose lines here are additive and are not run by that test. The cause is not established: the run kept no line from the startup driver, so a slow start and a start the driver ended cannot be told apart. The test waited 20 s for a start the product allows 120 s. It now waits the product's budget plus 15 s; the first case stops early once two reads in a row find the session gone; a failure prints the driver's lines; and the unknown-dialog case now also requires the rule that ended it. The file is added to this change's tests. No product code changed. Not run by hand; the line runs it.

**Reviewer:** independent reviewer subagent, fresh, on the whole change from a5438a7c3; the verdict naming the exact tree is on the pull request, because writing it here would change the tree.

### 2026-11-30, 17:17 Pacific — Release-note Evidence

Commit b4259485d1 adds the controlled before-and-after peer-fit example and restart-hold assertions to the release note. The examples match tests/unit/local-verify-peer-deadline-scale.test.ts. How often disk work raises the load average on the live fleet remains unmeasured.

- **Over-block and under-block.** No change to accepted inputs or verifier decisions. The example establishes the decision for the stated fixture inputs. It leaves fleet frequency unmeasured.
- **Layer and authority.** The release note reports existing test evidence. It adds no detector, policy or authority under docs/signal-vs-authority.md.
- **Interactions.** Release-note assembly can include the Evidence section. The edit changes no runtime behavior, test, setting or release-gate rule.
- **External surfaces and machines.** Readers of the same published release receive the same text. The change adds no machine-local state, replication, notices or service traffic.
- **Rollback.** Correct the release text at its source. Runtime state and configuration need no repair.

### 2026-12-01 — Independent review binding

The November 30 Evidence addendum changed this artifact's bytes, invalidating
the hash in the earlier full-coverage review trace. The narrower trace also
missed four verifier files. This review binds the current artifact to all six
flagged verifier paths at the reviewed code head. It changes the review
evidence only. No code, tests, runtime behavior, policy, or fleet state changes.
The shared verifier still checks the current merge tree and review evidence
before merge. Rollback is a documentation change and requires no state repair.
