# Side-Effects Review — An Accepted Ordinary PR on a Silent Peer Is Taken Back

**Version / slug:** ordinary-peer-silent-taken-back
**Date:** 2026-12-19
**Author:** Echo, Small Failures (Chief of Staff b440d82b; scope Ladder Operations 45fc1140)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** correction — corrects: observed: an accepted ordinary PR on a peer that went away (an M5 outage) waited out the 60-minute run bound before running anywhere else — surface: Local Verify takes such an attempt back after 10 continuous minutes of failed polls when the travel fallback is explicitly on for that peer, and runs it on the coordinator

## Summary of the change

Why: in the coordinator's result poll an accepted ordinary PR whose peer stopped answering was ended only at the run bound (PEER_LIMITS.maxRunMs, 60 minutes), the unreachable-past-run-bound path. Until then nothing else could run it. During an M5 outage one change waited up to an hour. Main checks already had a take-back after mainSilentMs (5 minutes).

1. src/localVerify/peer.ts: PEER_LIMITS.ordinarySilentMs = 10 * 60_000.
2. src/localVerify/LocalVerifyService.ts, coordinator result poll:
   - A new in-memory map remoteSilence keeps, per attempt, an unbroken run of failed polls (no answer, unknown, or an answer for the wrong slot): since and lastAt. A poll more than two poll intervals after the previous one starts the run again, so a gap in this machine's own polling never counts as the peer's silence. Any other answer deletes the run where the answer is first recorded, before the completion, waiting and disputed paths that return early; so does the accept. abandonRemote, the import path and the peer-busy and refused dispatch answers delete it.
   - The take-back, just before the res === null branch, needs all of these:
     - the entry is an ordinary PR: no kind, no stack, no stackPin, no trialReceiptExpected, base main;
     - the marker state is accepted;
     - the run covers at least ordinarySilentMs (lastAt minus since);
     - ordinaryTravelFallback(peer): the routine dispatch policy parses as enabled, its preferredPeerMachineId is this peer, and the raw setting has reserveOrdinaryForPreferredPeer === false. A missing key, any other value, no policy or an unreadable setting is not confirmation. The setting is read after the poll's await.
   - Then the lease is read again. If it is not held, if its epoch differs from the one read before the poll (this includes the same holder at a new epoch), or if the marker is not current, nothing happens.
   - Otherwise the take-back is saved first: the queue is persisted with the marker removed and remoteAttempts at PEER_LIMITS.maxAttemptsPerEntry, before the hold ends or the cancel is sent.
     - If that save fails, the marker and the previous remoteAttempts are put back and the event peer-take-back-unsaved is audited (once per silence run). The take-back sends no cancel and ends no hold. The poll then falls through to the existing branches, so the run bound still ends the attempt as before. A reboot restores an attempt that was never retired, and the next poll tries the take-back again.
     - Only after a successful save does abandonRemote(entry, 'ordinary-peer-silent', { failure: false, cancel: true }) run. It clears the marker, requests the cancel and ends the peer hold; its own save writes the same content. The PR is then locally eligible.
   - The peer breaker plays no part: an open breaker alone (for example three transport failures on a broken result route while the reservation is on) never retires an attempt.
3. Not changed:
   - main entries keep main-peer-silent;
   - disputed markers and waiting (adoption) markers return before this point, as before;
   - stacked, trial and stack-pinned attempts are excluded;
   - a peer that answers is untouched;
   - no time limit other than the new one changes.

Tests: tests/unit/localVerify/peerWorksThroughRestart.test.ts adds a describe block with thirteen cases on its coordinator harness (real files, fake peer, lease, clock and policy):
- confirmed fallback, kept below 10 continuous minutes and taken back at 10, with attempts spent and saved, the cancel requested, and no second dispatch;
- no take-back without confirmation in each of six cases: reservation true; the key missing; no policy; policy off; another preferred peer; the string "false";
- an answering peer is kept for 30 minutes;
- one answer in the run starts the count again;
- a 12-minute gap in this machine's polling starts the run again;
- the transition: silent under reservation for 15 minutes is kept, then taken back on the first poll after the reservation is turned off explicitly;
- a lease change during the poll retires nothing, both for another holder and for the same holder at a new epoch;
- after the take-back, no poll and no import;
- a failed save (a directory in the place of queue.json.tmp) keeps the marker and attempts in memory and on disk, sends no cancel and starts no local run; after a reboot the attempt is restored and its late signed success imports;
- after a saved take-back and a reboot, a late signed success is never polled or imported, and the PR is never sent to a peer again;
- a restart starts the run again;
- a finished answer whose open-PR check cannot be read still ends the silence run, so it is never taken back as silent;
- a queue that cannot be written never holds the PR past the run bound: the existing unreachable-past-run-bound rule still ends the attempt.
No test is deleted, skipped or relaxed.

## Paths after the take-back (listed before review)

- **Late result:** the marker is gone, so the attempt is not polled again. Any answer already in flight is caught by the existing entry.remote !== m check (peer-late-answer) and imports nothing.
- **Lease change:** re-read after the poll and compared with the epoch read before it. A lease that was lost, moved, or kept by the same holder at a new epoch retires nothing here; the next tick's markerEpochDecision handles it as before.
- **Restart:** remoteSilence is in memory, so a restart starts every run again: silence before the restart never counts.
- **A peer that recovers mid take-back:** the take-back runs in the same synchronous step after the poll's await. A peer that answers later finds its attempt cancelled; the cancel is best effort, as for every other abandon.
- **A second poll after the take-back:** none; the poll loop reads entry.remote, which is now undefined.
- **A failed queue write:** the take-back's retirement is saved before anything is released. On a failed save the in-memory marker and attempts stay as they were and the take-back sends no cancel and runs nothing, so memory and disk agree; the existing run-bound and unknown-grace branches still apply in their old order (cancel, then a best-effort save). A reboot restores the same unretired attempt, and a late signed success then imports as the attempt's own result. Other abandonment paths are unchanged.
- **A reboot after a saved take-back:** the committed queue has no marker and spent attempts, so the attempt is never polled again and a late signed success is never imported; the PR is never offered to a peer again.
- **Locally eligible, but the Studio's own slot is busy:** it waits in the queue like any local entry.

## Decision-point inventory

One: when an accepted remote attempt is given up. For ordinary PRs only, it now also happens on ten continuous minutes of failed polls under explicitly confirmed travel fallback, after a lease re-read, instead of only at the run bound. invariant: deterministic by design. The operator's explicit policy value, not an inferred health signal, decides fallback.

## 1. Over-block

None. It frees work; it never holds it.

## 2. Under-block

A peer that is slow but alive answers its polls, so it is never taken back.

## 3. Level-of-abstraction fit

It sits beside the main-peer-silent rule in the same poll and uses the same counters.

## 4. Signal vs authority compliance

The breaker is a signal only and does not take part. Authority is the operator's explicit reservation-off setting for that peer, together with ten continuous minutes of failed polls; neither alone retires an attempt.

## 5. Interactions

- The PR's remote attempts are spent, so the dispatcher never offers it to another peer.
- While the reservation is on, nothing is ever retired by this rule, so the reservation's wait for the preferred peer is unchanged.

## 6. External surfaces

One audit reason, ordinary-peer-silent, on peer-attempt-abandoned; one audit event, peer-take-back-unsaved.

## 7. Multi-machine posture (Cross-Machine Coherence)

Coordinator only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the coordinator result poll, main-peer-silent, PEER_LIMITS.
- **Found:** on 19 Dec 2026 an M5 outage held one accepted ordinary PR for close to an hour; main checks were already taken back after 5 minutes, ordinary PRs waited until 60.
- **Differs:** the first take-back for ordinary PRs.
