---
title: "Local Verify: take an accepted ordinary PR back from a peer that went silent"
slug: "local-verify-ordinary-peer-silent-takeback"
author: "echo"
parent-principle: "Structure beats Willpower"
parent-spec: "docs/specs/local-verify-peer-works-through-restart.md"
eli16-overview: "docs/specs/local-verify-ordinary-peer-silent-takeback.eli16.md"
tier: 2
review-convergence: "2026-12-20T05:08:17.521Z"
review-iterations: 4
review-completed-at: "2026-12-20T05:08:17.521Z"
review-report: "docs/specs/reports/local-verify-ordinary-peer-silent-takeback-convergence.md"
related-work-review-sha256: b657b47c732ed5342ecb50d6035179cedb77da0fc8c430f8552eae65d5351694
cross-model-review: "codex-cli:gpt-6.3-astra"
single-run-completable: true
frontloaded-decisions: 3
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (Small Failures), the author, after reading the convergence report (4 rounds, final round 0 design findings from the all-lens reviewer and Codex) and its post-convergence edits (ladder wording per Ladder Operations; owner line without an internal conversation number); not a constitution or protected-list change. Ladder Operations reviews the change before issue (Tier 2, 09e8366b)."
---

# Local Verify: take an accepted ordinary PR back from a peer that went silent

## Problem

The test line runs on a coordinator (the Studio, which holds the Local Verify lease) and peers (the M5, and others). When a peer accepts an ordinary PR, the coordinator polls it for the result every `PEER_LIMITS.pollMs`. If the peer stops answering, nothing on the coordinator ends that attempt before the run bound: the `unreachable-past-run-bound` branch in `pollPeers` (`src/localVerify/LocalVerifyService.ts`) waits until `remoteRunBoundMs(m)` (60 minutes, judged by progress under the parent spec's section E). Until then the entry holds its marker, so no other machine and not the coordinator itself can run it.

On 19 Dec an M5 outage held one accepted PR this way for close to an hour while the coordinator was idle. Main checks already have a shorter rule: `local-verify-main-on-peer.md` rule 10 takes a `main` reservation back after `mainSilentMs` (5 minutes) of silence. Ordinary PRs have none.

**Where this rule applies, and where it deliberately does not.** Ordinary PRs on this agent run under the reservation from #4806: `reserveOrdinaryForPreferredPeer: true` leaves them for the preferred peer (the M5), and the coordinator stays on main checks by design (Chief 65b867a2, 19 Dec). While the reservation is on, an ordinary PR waiting for a silent M5 is the intended behaviour, and this rule does nothing. The rule is for *travel fallback*: the state after the reservation has been switched off for that peer (`reserveOrdinaryForPreferredPeer: false`), when ordinary PRs are meant to run elsewhere and an attempt the peer accepted before it went silent would otherwise still hold its PR for up to the run bound. Switching to travel fallback is not an operator step: it is the coordinator's agent setting the reservation to `false` (on this agent, Ladder Operations, under Chief bab83b65's restore-the-working-route authority). What prompts it in this case is the peer breaker signal (`local-verify:peer-breaker:<peer>`), raised when the breaker newly opens after `breakerFailures` (3) result polls with no answer at all, at most about three minutes (earlier no-answer polls can carry over) (not again if the breaker was already open for another reason), because each of those calls `peerFailure('result-unreachable')`. An `unknown` answer counts toward the silence run but not toward the breaker, so a peer answering `unknown` reaches the breaker later or not at all; such an attempt ends at the unknown grace instead. The reservation's own five-minute alert (`observeReservation`) does not fire here: it watches a reserved PR waiting without dispatch and stands down while the peer holds any attempt. The installed guidance ("Reserved verification") names only that five-minute alert, and the breaker signal's own note says the coordinator now runs every verify itself, which is not true while the reservation holds ordinary work or an attempt is outstanding. Correcting both texts is tracked (Left behind). The silence run is counted whatever the setting, so once the switch is made, an attempt already silent for 10 minutes or more is taken back at the next poll. The 19 Dec hour would have been saved only from that point; this spec does not claim more.

The parent spec (`local-verify-peer-works-through-restart.md`) covers the other direction: section D keeps a peer's run going while the *coordinator* is unreachable, and section E ends an attempt on progress evidence. Neither lets the coordinator give up on a silent *peer* early.

## Proposed design

One new branch in `pollPeers`, checked after each result poll, before the run-bound branch.

### A. When an attempt is taken back

All of these must hold at that poll:

1. **The entry is an ordinary PR on main:** no `kind` (not a `main` verify), not a stack, no stack pin, no trial receipt expected, `baseRefName === 'main'`.
2. **The coordinator is not restoring its queue, and the peer accepted the attempt with a known endpoint:** while `restoreQueue` runs, `persistQueue` defers its write until the restore finishes, so a save could not be durable before the cancel; the take-back waits for the next poll after the restore. `m.state === 'accepted'` and the marker carries an `endpointDigest`. A marker still in `sending` (the peer died during dispatch) is left to the existing rules (the run bound, the unknown grace, or a later `running` answer that accepts it): whether the peer ever received the request is unknown. A marker with no endpoint digest is disputed and returns earlier in `pollPeers`, before any silence is counted.
3. **Continuous silence for `PEER_LIMITS.ordinarySilentMs` (10 minutes).** A per-attempt run `remoteSilence = { since, lastAt }` (in memory) starts at the first failed poll and grows on each further failed poll. A failed poll is no answer, an `unknown` answer, or an answer for the wrong slot (which `pollPeers` treats as no answer). Any other answer deletes the run at the point the answer is first recorded (beside `remoteLastOkAt`), before the completion, waiting and disputed paths that return early, so a finished answer whose open-PR check could not be read still ends the silence. The accept answer also deletes the run. A result poll that was already in flight when the accept arrived can still count once, from its own start time; so at most one poll interval of silence from before the accept can count, which can bring a take-back forward by up to a minute. A gap of more than `2 * pollMs` between two failed polls starts it again, so a coordinator that was itself paused or busy never counts its own gap as the peer's silence. `now` is read before each poll is awaited, and a result request times out after 10 seconds (`makePeerClient`, `localVerifyWiring.ts`), well under `pollMs` (60 s), so a peer that does not answer at all still produces failed polls about a minute apart. If polls ever came more than `2 * pollMs` (120 seconds) apart, for example because requests hung far beyond their timeout, the gap rule would keep restarting the run and the rule would never fire, which is the safe direction. The condition is `lastAt - since >= ordinarySilentMs`: 10 minutes of elapsed time from the first failed poll, which is eleven polls at the normal cadence (fewer if polls are slower but under 2 * pollMs apart).
4. **Travel fallback is explicitly on for this peer.** `ordinaryTravelFallback(peer)`: the routine main dispatch policy parses (`parseRoutineMainDispatchPolicy`), names this peer as `preferredPeerMachineId`, and its raw `reserveOrdinaryForPreferredPeer` is exactly `false`. A missing key, `true`, any other value, no policy, an unparseable policy, another preferred peer, or a read that throws all mean *no*, and the attempt is left to the existing rules. While the reservation is on (#4806), ordinary PRs are meant to wait for that peer, so taking them back would fight the agent's own setting. Other peers are left out on purpose: the explicit `false` naming a peer is the only recorded consent to run ordinary work away from a peer; with no policy, or for a peer the policy does not name, there is none, and the fleet's behaviour stays exactly as today. The peer health breaker plays no part: an open breaker is not consent to run here.
5. **The lease fence holds.** A fresh `leaseState()` read: this machine holds the lease, at the same epoch it read before the poll, and `markerCurrent(m, leaseNow, …)` is true (the parent's single current-marker test, including adoption). If any part fails, nothing is retired and the rest of that poll is skipped; the parent spec's lease-change rules (section C.3) decide on later ticks, and the run bound is checked again on the next tick.

**Order in `pollPeers`.** The take-back is checked after the main-peer-silent rule (rule 10) and before the `unknown`-grace and run-bound branches. So an attempt that has been silent for 10 minutes and then answers `unknown` is retired by this rule (`ordinary-peer-silent`, `failure: false`) rather than as `unknown-attempt` (`failure: true`); every earlier poll with no answer has already counted against the peer's breaker (below; an `unknown` answer does not).

> Replaced on 29 December 2026: an `unknown` answer no longer ends an attempt after two minutes, and it no longer counts as a failure. The sentence above stays as it was approved. See "Amendment of 30 December 2026" at the end.

### B. How it is taken back (save first)

1. Set `entry.remote = undefined` and `entry.remoteAttempts = PEER_LIMITS.maxAttemptsPerEntry`.
2. `persistQueue()`.
3. Put the marker back in memory (`entry.remote = m`).
4. **If the save failed:** restore `remoteAttempts`, audit `peer-take-back-unsaved { pr, peer, attemptId }`, and fall through to the existing branches. The take-back itself sends no cancel, ends no hold and runs nothing here. The attempt is still the peer's, on disk and in memory, and the existing rules still apply to it, in their existing order: the poll goes on to the run-bound branch, so a queue that cannot be written never holds the PR past the run bound. The next failed poll tries the take-back again. The retry is braked by the poll cadence (one try per `pollMs` per attempt) and ends when the attempt ends (take-back saved, run bound, peer answer); `peer-take-back-unsaved` is audited once per silence run, and each failed write is already audited by `persistQueue` as `queue-persist-failed`.
5. **If the save succeeded:** `abandonRemote(entry, 'ordinary-peer-silent', { failure: false, cancel: true })`. That clears the marker and the per-attempt poll state, ends the peer restart hold, audits `peer-attempt-abandoned` with reason `ordinary-peer-silent`, sends one best-effort cancel to the peer, and saves the queue again. The entry is then an ordinary queued PR with its peer attempts spent, so it is run on the coordinator and is not sent to a peer again while this queue entry lives. The attempt budget belongs to the entry: if the PR is later admitted afresh (a new entry), it gets a fresh budget, and its new attempt has a new `attemptId`, so the old attempt's result still cannot be imported for it.

`failure: false`: every earlier poll with no answer has already called `peerFailure('result-unreachable')`, so the breaker has seen that silence (an `unknown` answer within its grace does not call it). A saved take-back returns before that call, so it is one fewer `result-unreachable` count, on that poll only; `failure: false` avoids counting the same silence a second time.

### C. Late results are excluded

A result the peer produces after a take-back is never imported, by these existing mechanisms:

- **No marker, no poll.** Results are read only for an entry whose `entry.remote` is the marker. After a saved take-back the entry has none, on disk and in memory, so the attempt is never polled again, before or after a coordinator restart.
- **A poll already in flight is dropped.** When its answer arrives, `pollPeers` checks `entry.remote !== m`, audits `peer-late-answer` and returns without reading the record.
- **The attempt is never re-sent.** `remoteAttempts` is at the maximum, so this entry is not dispatched to any peer again. A new head is a new entry with a new `attemptId`, and the peer result trust checks only accept a record for the marker's own attempt, head, base and lease epoch (`importRefusal`, `peer.ts`) that is signed by that peer (`peerResultUnverified`, `local-verify-peer-result-trust.md`).
- **Only the lease holder acts on a result.** Landing is offered only by the lease holder (`offerMerge`, `startMergeHandoff`) from a record it imported. A peer's run produces a record that leaves the peer only as the answer to a result poll. So a peer that keeps running after a take-back cannot change the repository.

### D. Duplicate work that can happen

In a partition the peer may be alive and still running while the coordinator cannot reach it. The cancel in B.5 is sent once and is then lost. This is the same outcome `local-verify-main-on-peer.md` rule 10 already accepts for `main` reservations, and the parent spec's section D keeps it so: a peer never cancels because its coordinator is unreachable.

- **What runs twice:** the same PR head is tested on the peer (until its own end) and on the coordinator. That costs machine time only; the peer's result is discarded unread (C).
- **How long the peer copy can run:** usually until the run simply finishes (about 23 minutes for an M5 ordinary run), after which the slot is free. At the latest, until the peer ends it itself: at its run bound (judged by progress when `peerWorksThroughRestart` is on, section E: from 60 minutes after accept, ended when stalled, unmeasurable or the child is gone, 150-minute backstop; a flat 60 minutes when the setting is off), when its peer role is switched off, or when it becomes the lease holder (`checkPeerAttempt`). One peer slot is busy for that time; with two slots the peer still takes work on the other. It refuses with `peer-busy` when both are busy, and also for its own reasons (draining, memory pressure, a pause), as today.
- **Compared with today:** the existing `unreachable-past-run-bound` branch already abandons such an attempt at the run bound and runs the PR elsewhere, and could then send it to another peer, because its attempts were not spent. This rule starts the coordinator's copy earlier, so the time both copies run can be longer than today (up to the peer's own bound, D above); in return the PR gets a verdict about 50 minutes sooner, and the second-peer case is gone. It adds no new kind of duplicate work: two copies of one head, one of them discarded unread.
- **What does not happen:** no second verdict is used, nothing is landed twice, and no second peer is asked for this queue entry. The take-back only ever moves the run to the coordinator. (A later fresh admission of the PR is a new entry with a new budget, as today.)
- **Known cost, tracked:** once the peer answers again, the coordinator does not re-send the cancel for an attempt it no longer holds, so the orphaned run uses one peer slot until its own end. This is capacity, not correctness, and it is bounded as above. A re-sent cancel on the first answer after a take-back is a separate change, tracked as commitment CMT-5427 (owner: Small Failures; due 22 Dec 20:00 PT; see Left behind).

### E. Lease and persistence boundaries

- **Lease:** the take-back acts only when this machine holds the lease at the same epoch as before the poll and the marker is current. The epoch check guards against a lease change *during* the poll: if the lease moved, or changed epoch while the poll was out, this rule does nothing at that poll and the parent's C.3 decides on later ticks. When C.3 adopts an attempt at a new epoch earlier in the same poll, the silence counted before the adoption still counts, because it is silence of the same attempt on the same peer. The fence is only as strong as this machine's own `leaseState()` view: a split brain in which two machines both believe they hold the lease is the same before and after this change, and is the lease's own concern.
- **Persistence:** the take-back's retirement is durable before its side effects (hold end, cancel). A crash or a failed save during the take-back therefore leaves either the original attempt (still the peer's, its late answer importable as before) or a retired one. The existing run-bound and unknown-grace branches keep their old order (cancel, then a best-effort save): if the queue still cannot be written when one of them ends the attempt, a reboot can bring back a cancelled attempt as the peer's, exactly as today; the peer then either answers `unknown`, and the attempt ends at the unknown grace, or, if it had finished before the cancel, still holds its signed result, which the restored attempt can import as its own. Both are today's behaviour for those branches and are not changed here.
- **Restart:** `remoteSilence` is in memory. A coordinator restart starts the 10 minutes again; silence before the restart never counts. This only delays a take-back, never causes one.
- **Two coordinators across a lease move:** the take-back acts only on the lease holder, at an unchanged epoch, on a current marker. A new holder process starts with no silence run, so it takes back only after its own 10 minutes; when C.3 adopts an attempt within the same process, the run carries across the adoption (above). A non-holder may still poll while it waits to adopt, under the parent's rules, but never takes back.

## Decision points touched

| Decision point | Classification | Basis and evidence |
|---|---|---|
| Take back an accepted ordinary attempt from a silent peer (`pollPeers`) | judgment-candidate; floor: bounded action space (take back, or leave to the existing rules); conservative default: leave it, which is today's behaviour, chosen whenever the setting, the lease or the polling record is unreadable or in doubt; fallback ladder ends at the existing deterministic run-bound branch; arbiter: the coordinator agent's `reserveOrdinaryForPreferredPeer` setting, which switches the rule off entirely while it is true. | A wrong take-back costs one duplicate local run and the peer attempts of this queue entry; it cannot produce a wrong verdict or a second landing (C). That cost asymmetry, against up to an hour of an idle line, is the basis. |
| Travel fallback confirmation (`ordinaryTravelFallback`) | invariant; basis: enumerable-domain; evidence: the setting has a closed set of states (policy absent, unparseable, another peer named, reservation true, key missing, any other value, false); the choice that only an explicit `false` naming this peer counts as consent is made because it is the only state in which the agent has recorded that ordinary work may run away from that peer (#4806 guidance). | |
| Save failure (`peer-take-back-unsaved`) | invariant; basis: irreversible-consequence; evidence: a cancel sent before a durable retirement could leave a cancelled attempt that a reboot restores as live; the take-back's rule is "no side effect of its own without a saved retirement"; on a failed save the attempt falls through to the existing rules, which keep their existing order. | |
| Branch order and `failure: false` | invariant; basis: irreversible-consequence; evidence: counting the take-back as a peer failure would double-count silence the breaker has already seen on every earlier poll, and could open the breaker on a peer the agent has only deliberately bypassed. | |

## Fixed limits

| Limit | Value | Kind | Reason |
|---|---|---|---|
| Continuous silence before take-back (`PEER_LIMITS.ordinarySilentMs`) | 10 min | judgment default, not a floor. Evidence: M5 ordinary runs take about 23 minutes (parent spec, Fixed limits), so 10 minutes is under half a run; it is 10 minutes of elapsed silence (eleven polls at the normal cadence); it is twice `mainSilentMs` (5 min), which already governs the same silence for main checks. No measured M5 restart length is on record (the parent spec records update pauses, not restart gaps). | Counterexample it rejects: a healthy peer doing its own restart for more than 10 minutes while in travel fallback. That attempt is taken back and run twice. The cost is one duplicate run, never a wrong verdict, and only in travel fallback, where ordinary work is already meant to run without that peer. The agent's arbiter is the setting: while the reservation is on, the limit never applies. |
| Gap that restarts the silence run | `2 * pollMs` | judgment tolerance: one missed poll of slack. | Tells the coordinator's own pause apart from the peer's silence; it can only delay a take-back. No legitimate counterexample found. |
| Peer attempts per entry after a take-back | set to `maxAttemptsPerEntry` (2) | existing ceiling | Spending them keeps the PR on the coordinator. Counterexample it rejects: a second idle peer while the coordinator is busy. That peer is not used, because the first peer may still be running the same head, and a second peer would add a third copy; the coordinator is the one machine whose run cannot collide with the lease holder's own landing. |

## Multi-machine posture

- `remoteSilence`: in memory on the lease holder only. machine-local-justification: operator-ratified-exception, commit 6a8c3a2c26afeb3df573d5a9ae9e93ce775b3f17 (the approved Local Verify capacity spec, whose queue, dispatch and peer state are lease-holder-local). A new holder process starts with none, which only delays a take-back.
- The retired entry (`remote` cleared, `remoteAttempts` at the maximum) is in the lease holder's `queue.json`, under the same ratification.
- The setting read is the existing routine main dispatch policy; nothing new is stored.
- The new audit lines (`peer-take-back-unsaved`, and `peer-attempt-abandoned` with reason `ordinary-peer-silent`) go to the lease holder's Local Verify audit log, under the same ratification.

## Maturation plan

- **ladder:** not applicable: this adds no new flag. The rule uses the existing routine dispatch policy and requires reserveOrdinaryForPreferredPeer to be explicitly false for the named peer.
- **test-agent-live:** a throwaway coordinator and peer pair with the routine dispatch policy naming the peer and `reserveOrdinaryForPreferredPeer: false`. After the peer accepts an ordinary PR, its server is stopped. Expected: `peer-attempt-abandoned` with reason `ordinary-peer-silent` about 10 to 11 minutes later, a local run, and no `peer-imported` for that attempt after the peer comes back. The same run with the reservation `true` must show no take-back.
- **dev-agent-live:** Echo's Studio (coordinator) and M5, on install. The rule stays idle while the reservation is on, and acts only after Ladder Operations sets travel fallback.
- **graduation criterion:** over the first 3 real take-backs on Echo, each is followed by a local verdict for that PR, with zero `peer-imported` rows for a retired attempt and zero second landings; and over the same period, zero `ordinary-peer-silent` rows while the reservation is `true`. Any violation is an adverse event and reverts the change.
- **fleet:** ships to every agent on merge. It is inert unless an agent's own policy names a peer with `reserveOrdinaryForPreferredPeer: false`, so no fleet flip is needed.
- **dark-window:** none for the code. Its behaviour stays dark on each agent until that agent sets travel fallback for a peer.
- **owner:** echo (Small Failures). **Review date:** at the third real take-back, or at once on an adverse event.

## Tests

Unit, `tests/unit/localVerify/peerWorksThroughRestart.test.ts`, block "ordinary-peer-silent: an accepted PR on a silent peer is taken back only in confirmed travel fallback" (13 tests; the first 11 passed on the screened head lr3c, the last two are new in this revision and run in its screen):

- confirmed fallback: kept through 9 minutes of failed polls, taken back at 10: attempts spent and saved, cancelled there, never re-sent;
- not confirmed (reservation true, key missing, no policy, policy off, another preferred peer), with the breaker open or not: never retired;
- a peer that keeps answering is kept;
- one answer in the run starts the count again;
- two failed polls across a long poll gap are not continuous: the gap starts the run again;
- the fallback transition: silent under reservation is kept, taken back once the reservation is explicitly turned off;
- a lease change during the poll (another holder, or the same holder at a new epoch) retires nothing;
- a late answer after the take-back is never polled or imported;
- a failed save keeps the marker and attempts, sends no cancel and runs nothing here; after a restore the attempt is still the peer's and its late answer imports;
- after a saved take-back and a reboot, a late signed success is never polled or imported, and the PR is never sent to a peer again;
- a restart starts the run again: silence before it never counts;
- a finished answer whose open-PR check cannot be read still ends the silence run, so it is never taken back as silent;
- a queue that cannot be written never holds the PR past the run bound: the existing rule still ends the attempt, and the unsaved take-back is audited once.

The `!this.restoring` guard has no test of its own: `restoreQueue` runs at boot, before any silence run can exist, so the guard is defensive.

The full verification run is required before landing (Ladder Operations).

## Risks

- **Duplicate execution in a partition:** accepted and bounded (D). Machine time only.
- **A wrong take-back of a healthy but unreachable peer:** costs one local run; no wrong verdict is possible.
- **Setting misread:** any doubt reads as no confirmation, which is today's behaviour.
- **Change class:** fix (correction): the coordinator kept a silent peer's accepted ordinary attempt for the full run bound in travel fallback. Tier 2 (Ladder Operations 09e8366b).
- **Rollback:** revert the commit. Older code reading a retired entry sees an ordinary queued PR with its peer attempts spent and runs it locally, which is safe.

## Parent spec change

This spec adds a coordinator-side rule to `docs/specs/local-verify-peer-works-through-restart.md`: an accepted ordinary attempt on a peer that has failed every result poll for `ordinarySilentMs`, with travel fallback explicitly confirmed for that peer, is taken back as above. It is checked after the main-peer-silent rule and before the `unknown`-grace and run-bound branches. Sections D and E are unchanged.

## Related work

```related-work-json
{
  "observedAt": "2027-01-02T00:08:06Z",
  "paths": [
    "src/localVerify/LocalVerifyService.ts",
    "src/localVerify/peer.ts"
  ],
  "keywords": [
    "travel fallback",
    "reserveOrdinaryForPreferredPeer",
    "ordinarySilentMs",
    "unreachable-past-run-bound",
    "silent peer",
    "take back",
    "unknown-attempt",
    "unknownGraceMs",
    "giveUpForgotten",
    "late result",
    "late answer"
  ],
  "semanticScope": "When the coordinator may stop waiting for an accepted ordinary PR on a peer that stopped answering, retire that attempt and run the PR itself, and what keeps a late peer result out. For the amendment of 30 December 2026: what happens to an attempt that a reachable peer no longer knows. For the amendment of 1 January 2027: when the finished result of an attempt that was taken back still counts.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "GET /projects searched again at 00:08Z for silent peers, attempts taken back and late results. The test line as a whole has its project; none is about a late result.",
      "locator": "evidence:get-projects-20270102T0008Z",
      "limit": "Keyword match over the stored text of each project.",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "All docs/specs/local-verify* on main e9aa82c7 searched for \"unknown attempt\", \"unknown answer\", unknown-attempt, unknownGraceMs and ordinarySilentMs; the passages found were read. The three specs matched on 20 December stay matched. Searched again on main ab73e159 for \"late result\", \"late answer\" and \"taken back\": in the Local Verify specs only the sentence of the capacity spec that one attempt wins, which stays true.",
      "locator": "repo:docs/specs/local-verify-capacity.md",
      "matchCount": 4,
      "matches": [
        {
          "ref": "repo:docs/specs/local-verify-peer-works-through-restart.md",
          "decision": "extend",
          "reason": "Parent. Its sections D and E cover the peer side and progress judgment; the coordinator kept an accepted ordinary attempt on a silent peer until the run bound. This spec adds the coordinator's take-back for that case and leaves D and E unchanged."
        },
        {
          "ref": "repo:docs/specs/local-verify-main-on-peer.md",
          "decision": "extend",
          "reason": "Rule 10 takes a main reservation back from a silent peer after 5 minutes; this spec reuses that outcome for ordinary PRs. Its sentence that an \"unknown attempt\" answer takes the reservation back after 2 minutes is replaced by #5688 as well, because the new check comes first for main too."
        },
        {
          "ref": "repo:docs/specs/local-verify-capacity.md",
          "decision": "extend",
          "reason": "The first place of the replaced rule: an unknown answer more than 2 minutes after sending clears the marker, and its breaker paragraph counts an unknown attempt as a failure. The amendment states what #5688 does instead."
        },
        {
          "ref": "repo:docs/specs/local-verify-merge-authority.md",
          "decision": "set-aside",
          "reason": "Names this spec as related work for its own retry allowance; it says nothing about an unknown answer."
        }
      ],
      "limit": "Word search plus reading the passages found. The routine main dispatch spec matched on 20 December is no longer in docs/specs; its setting is still read by the code."
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list, all open PRs at 00:08Z with their files: none touches the two source files or this spec.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "git log on main ab73e159 for the two files since 2026-12-25, every title read, and the changes to these two files opened for #5688, #5577, #5097, #5589, #5770 and #5767.",
      "locator": "https://github.com/JKHeadley/instar/pull/5688",
      "matchCount": 6,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5688",
          "decision": "extend",
          "reason": "The change this amendment records: a forgotten attempt is given up without a failure after two answers, an accepted cancellation and an empty place."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5577",
          "decision": "set-aside",
          "reason": "Gives up a FINISHED run that an older version of the coordinator had sent; the peer still knows that run."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5097",
          "decision": "set-aside",
          "reason": "A peer paused because it did not answer is used again after its first answer; the pause itself, not an attempt."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5589",
          "decision": "set-aside",
          "reason": "While the preferred peer rests, the coordinator may let the bulk of a change be tested outside. It reads the same travel-fallback setting, but changes nothing about an accepted attempt."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5770",
          "decision": "set-aside",
          "reason": "A second try after a red repeats only what failed, and a restart does not test main again; it says nothing about an attempt on a peer that went quiet."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5767",
          "decision": "set-aside",
          "reason": "A second run may go to a borrowed machine beside the first; its give-up rules for that machine are its own."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "GET /initiatives searched again at 00:08Z for late results and peers that come back. The two reports matched before are still there; the signed peer result is a landed spec of this line and stays as it is.",
      "locator": "evidence:get-initiatives-20270102T0008Z",
      "limit": "Keyword match over item titles and descriptions; an item worded differently could be missed.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "feedback-4b74f4e7-a969-4556-8142-51843e513b4c",
          "decision": "set-aside",
          "reason": "A peer that idles after coordinator updates; this spec handles a peer that holds work and stops answering."
        },
        {
          "ref": "feedback-bd5fbe68-1dc0-45a2-bf03-ace3f10bf266",
          "decision": "set-aside",
          "reason": "Peers that stop sharing work on version skew; not a silent accepted attempt."
        }
      ]
    }
  }
}
```

## Frontloaded Decisions

1. The rule is always on and needs no setting of its own: the existing explicit `reserveOrdinaryForPreferredPeer: false` is the agent's recorded consent (Ladder Operations) to run ordinary PRs away from that peer, and setting it back to `true` switches the rule off.
2. No re-sent cancel in this change; it is tracked as CMT-5427 (Left behind).
3. The rule applies only in travel fallback for the named peer. Widening it to other peers or to the reserved state would change behaviour for every agent and would fight the reservation; it is not part of this change.

## Left behind

- **Re-sent cancel** on the first answer for an attempt the coordinator took back. Tracked: CMT-5427, owner Small Failures, due 22 Dec 2026 20:00 PT. Until then the orphaned run uses one peer slot until it finishes or reaches its own bound.
- **Reservation guidance and the breaker note.** The installed "Reserved verification" line names only the five-minute reservation alert, which stands down while the peer holds an attempt; it should also name the peer breaker signal. The breaker signal's note ("this machine runs every verify itself for the next 30 minutes") is wrong while the reservation holds ordinary work or an attempt is outstanding, and should say so. Tracked as CMT-5429 (owner Small Failures, due 22 Dec 2026 20:00 PT); a guidance change needs its own migration and is outside this code change.
- The take-back retry after a failed save keeps the poll cadence (one try a minute) with no backoff. Accepted: each try is one queue write, it ends at the run bound, `peer-take-back-unsaved` is audited once per silence run, and every failed write is already audited as `queue-persist-failed`.
- No measured M5 restart length exists to check the 10-minute default against; a measurement from the audit log would refine it.

## Open questions

*(none)*

## Amendment of 30 December 2026

This amendment records a change that is already on main: #5688, commit `3129de3a6885306f5a7cc6efd9836c9d60a53c85`, landed on 29 December 2026. It asks for nothing new. The approval at the top of this document covers the text above, not this section.

**What is replaced.** The paragraph "Order in `pollPeers`" says that an attempt whose peer answers `unknown` is retired as `unknown-attempt` with `failure: true` once the grace of two minutes (`PEER_LIMITS.unknownGraceMs`) is over. That no longer happens.

**What happens now.** `unknown` means that the peer can be reached and does not know the attempt, for example because it restarted. The attempt is given up without a failure (`unknown-attempt`, `failure: false`) only when all of this is true:

1. The peer answered `unknown` in two rounds in a row, and the grace is over. No answer at all starts the count again.
2. The peer accepted the cancellation, so a late request can no longer start the run there.
3. The peer's status shows that its place is empty, and the coordinator still holds the lease at the same epoch.

If one of these is missing, the attempt stays, and the next round asks again. If it stays until the run bound, it ends as `unknown-attempt`, also without a failure.

**What stays.** The take-back after 10 minutes of silence works as described above, with the same conditions; an `unknown` answer still counts as a failed poll for it. The check for a forgotten attempt comes before the take-back and before the main-peer-silent rule. Polls with no answer count against the peer's breaker as before.

## Amendment of 1 January 2027

Everything above stays as it was approved. This section replaces section C ("Late results are excluded") and the cancel in B.5.

**Why.** On 1 January the preferred peer lost only its internet connection, twice. It finished a run green while nobody could reach it. That run had been taken back minutes before the peer returned, so its result was thrown away and the same change was tested a second time for nothing.

**What is new.** The take-back itself, its conditions and its ten minutes do not change, and the coordinator still tests the change itself meanwhile. But the run on the peer is no longer cancelled. The coordinator keeps the attempt's marker in memory and asks the peer for it once per poll interval, beside the ordinary round and never waiting for it:

| The peer answers | What happens |
|---|---|
| nothing | it is asked again, at the longest until the run bound of that attempt |
| finished, green or red | the change gets its old reservation back, and the ordinary poll imports the result |
| still testing, and the change waits here | the change gets its old reservation back |
| still testing, and the repeat runs here | both go on, and the first to finish counts |
| finished with an error, or it does not know the attempt | nothing is taken; the change may be handed to that peer again |

**The same checks.** A late result enters only through the ordinary poll. So every check of sender, signature, head, base, verifier, policy, lease and limits applies as always. The same record checks are made once before the repeat is stopped, so a result that would be refused never ends a good repeat.

**Main.** The result counts when main is still the commit it was tested on, or when only certified releases came after it. After any other landing it is dropped, and the repeat goes on.

**One result.** The repeat is stopped through the existing replacement: the entry with the old reservation is saved first, and then the child is ended. A repeat that already has its own result on disk is left alone, and the late one is not recorded. If the repeat was recorded first, the change no longer waits, and the late result is dropped. After the repeat has been stopped, the result is fetched a second time. If the connection fails just then, the change waits up to ten minutes and is then tested again from the start.

**What it does not do.** An attempt that belongs to a pair is left out: it keeps the rules it had before this amendment. After a restart of the coordinator the attempt is forgotten, as before. A change that is held keeps its late result waiting until the hold ends. A dropped attempt that still runs on the peer is cancelled there, so it does not hold a place for nothing.

**Audit lines.** `peer-attempt-resumed` (with `state` and `repeatStopped`) and `peer-late-result-dropped` (with its reason).
