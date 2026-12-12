# Side-effects review — the lead's view of a busy or draining peer stays fresh

**Date:** 2026-12-11
**Author:** Echo, Echo Bugs (builder helper)

**Change class:** correction — corrects: observed: the lead's `GET /local-verify` peer rows showed the M5 idle (inFlight null, slotBusy false) while the lead's own attempt a7605ff0 (PR #4577) ran there, and showed no drain after one was set at 16:38Z on 2026-12-11 — surface: the lead's peer view is no longer a stale pre-dispatch snapshot

## Summary

`src/localVerify/LocalVerifyService.ts` and `src/localVerify/peer.ts`, plus unit tests in `tests/unit/localVerify/peerVerifier.test.ts`.

- **Root cause:** the coordinator cached each peer's status (`peerHealth.status`/`statusAt`) and re-read it only inside `dispatchOnce`'s per-peer loop. That re-read sat after `if (this.queue.some((e) => e.remote?.machineId === peer.machineId)) continue;`. It also came after the fit filter (a peer running our suite is often filtered out as loaded) and after the early returns. So for the whole of the lead's own attempt, the cached status was the idle snapshot read just before dispatch.
- **New `refreshOutstandingPeerStatus(client)`**, run at the very top of `dispatchOnce`. It runs only when some queue entry has a `remote` reservation, under the same `dispatchRunning` guard. It runs before `fitPeers` and before every early return. For each configured peer that holds an attempt of ours, it re-reads `client.status(peer)` when the last read is at least `PEER_LIMITS.statusMs` (30 s) old. It stores the answer (or `null` on failure) with `statusAt`, and marks the read `statusReadWhileBusy`.
- **The dispatch loop's own read** now also fires when `statusReadWhileBusy` is set, and clears the flag. So a read taken while busy never stands in for the read that offers the peer work.
- **`peersInfo()`** rows gain two fields: `statusAgeMs` (now − `statusAt`, null when never read) and `outstandingAttemptId` (this lead's reserved attempt on that peer, from the queue, with no network read).
- No new timer. The pass runs on the existing dispatch tick, which `tick()`'s `pump()` already schedules.

## Dispatch decisions are unchanged

`dispatchOnce` keeps its `@self-action-controller: local-verify-peer-dispatch` marker. The only new action is a status read, at most one per peer per `PEER_LIMITS.statusMs`, and only for peers holding an attempt of this lead.

- The "one outstanding attempt per peer" skip is untouched, so a busy peer is never offered work, even if its fresh status reads idle (tested).
- The `statusReadWhileBusy` flag forces the same re-read before a former busy peer is offered work. Before this change that read always happened anyway, because the cached status was already older than `statusMs`; the busy read only happens when it is.
- When there are no reservations, the pass does nothing and contains no `await`. The path is then the same as before, with the same timing.

## Breaker and the outstanding attempt

- A failed busy-peer read calls neither `peerFailure` nor `noteSuccess`. The breaker is untouched in both directions. This is deliberate: `pollPeers` already judges the busy peer's health through `result()` (`result-unreachable` → `peerFailure`). Counting status failures too would double-count one outage and open the breaker early.
- Note that `peerFailure` only sets `openUntil` and raises a signal. It never cancels or abandons an outstanding attempt, and `pollPeers` does not consult `peerHealthy`. So even a counted failure would not have ended the run. Not counting it also avoids a premature breaker signal and keeps later dispatch decisions unchanged.
- The pass does not call the borrowed-helper `onPeerStatus` hand-off (no helper notices or baseline pushes from this read). That stays with the dispatch-path read, as before.

## 1. Over-block

None. Nothing new is refused or held.

## 2. Under-block

None in dispatch. Stale paths that remain:

- A peer with no attempt of ours is still re-read only when the dispatch loop reaches it. If an early return happens (no fit peers, holds, pause, no lease, stopped), or the loop ends early (`pick()` returns null with nothing to dispatch), later idle peers keep their older status. Their `statusAgeMs` now shows how old it is.
- A drain set on an idle peer is therefore seen at the next dispatch read of that peer, as before.

## 3. Other readers of the cached status

These now see fresh data during the lead's own attempts.

- **`noteEpisodeProgress` (restart-episode telemetry):** a busy peer whose fresh status reads `inFlight` is counted as before. A busy peer whose read failed (`status: null`) is no longer counted as "available" for that tick. Before, it was counted from the stale idle snapshot.
- **The import's `knownHelpers`:** this is the union of `status.helpers` and the borrowed machine's helpers seen in the last day. The dispatch-time read already recorded the peer's helpers there. So a fresh status that drops a helper mid-run does not refuse that run's record when the borrowed seam is wired, as it is in production.

## 4. External surfaces

`GET /local-verify` peer rows gain the two read-only fields `statusAgeMs` and `outstandingAttemptId`. Existing fields and their meanings are unchanged. There are no new routes, config, secrets or permissions.

## 5. Rollback

Reverting the commit restores the dispatch-only status read and the old row shape.

## Seen before

Searched: lead shows busy peer as idle stale status | peer drain not seen by coordinator (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-11 ruling log (a whole-line stop of about 55 minutes on 11 Dec); 2026-11-29 merged #4116 (peer drain: no new work accepted, the held run finishes, peer side); 2026-11-29 memory note (reservation polling lost the race to new offers); 2026-12-11 ruling log (no supported route starts a queued change on a drained peer)
Differs: #4116 built the drain on the peer side; the lead never re-read a peer that held its attempt, so it showed that peer as idle and its drain unseen. This change re-reads such a peer for the lead view only and decides nothing.


## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context, did not write the change), 2026-12-11 ~08:48 PT. Verdict: CONCUR, no harm found.

The reviewer named one test gap, now closed: after a busy-time read, an attempt that ends inside statusMs must be re-read before the peer is offered work again. A test now covers it (the next PR goes to the peer once it reads idle). Test-only addition, no source change after the review.

Worst case noted by the reviewer: an unreachable busy peer can delay a dispatch pass by up to the status call's 10 s abort timeout, at most once per 30 s window. That is a delay, not a wedge: dispatchRunning is always reset and the tick never waits on dispatch.
