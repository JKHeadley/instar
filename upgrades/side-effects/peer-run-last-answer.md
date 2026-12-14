# Side-Effects Review — A peer run's last answer is shown on the coordinator's status

**Version / slug:** `peer-run-last-answer`

**Change class:** capability — ladder: not applicable: display-only fields on an existing read route (GET /local-verify, peers.reserved), and nothing reads them to decide, so there is no switch to stage

## What changes
- `src/localVerify/LocalVerifyService.ts`: the coordinator already asks each peer for an attempt's result every 60 s (`PEER_LIMITS.pollMs`). It now keeps that answer per attempt id in a display-only map (answer time, the peer's state, and from a running answer's progress the files finished, the last finish time and the distinct lanes running, at most 8). Each `peers.reserved` row gains `lastAnswerAt`, `peerState`, `finishedFiles`, `lastFinishedAt` and `runningLanes`. The entry is removed wherever the attempt ends: `abandonRemote`, the import, and the dispatch's busy and refused replies (a poll can answer while `run()` is still pending, so those two paths clear it too).
- `tests/unit/localVerify/peerVerifier.test.ts`: one case: a fake peer answers `running` with progress, then a bare `running`, then `unknown` past the grace; the row shows each answer and is gone, with its kept answer, when the attempt ends.

## Decision-point inventory
- None. The map is written after the poll and read only by `peersInfo()`. No decision in the poll loop, the hold file, the run bound or the import reads it.

## 1. Over-block
None: nothing is refused or held.

## 2. Under-block
None: nothing was blocked before.

## 3. Level-of-abstraction fit
The coordinator is the only place that sees the peer's answer; `peers.reserved` is where a session already reads which attempts are out. A second route or a peer-side read would duplicate the poll.

## 4. Signal vs authority compliance
A display signal with no authority.

## 5. Interactions
- The answer is noted after `if (entry.remote !== m) continue`, so an answer for an attempt that changed during the fetch is not kept.
- A `done` answer that is then rejected or imported is cleared by the same paths as the other per-attempt maps.
- Progress reaches the coordinator already parsed and bounded (`parsePeerProgress` in localVerifyWiring); this change also checks `running` is an array before reading it, and shows `lastFinishedAt` only when it is a representable date, so a malformed or out-of-range value cannot throw inside the tick or the route.

## 6. External surfaces
`GET /local-verify` rows gain five fields. Every existing test reads these rows with `objectContaining`; the console does not read `peers.reserved`. Agent awareness: the feature note `local-verify-main-on-peers` already sends agents to `peers.reserved` on that route, and the new fields carry plain names, so the note is unchanged.

## 7. Multi-machine posture
Machine-local by design: the map lives on the coordinator that polls; the peer is unchanged. A lead change starts with an empty map, and the next poll (at most 60 s) fills it.

## 8. Rollback cost
Revert one file and one test case; no stored state.

## Self-action
unbounded-self-action: n/a. Bounded by the attempts in the queue; one entry per attempt, removed when it ends.

## Evidence
- Turns 14 Dec 04:03 and the Chief's review: group 48 stood 23 minutes because a session on the Studio could see only that the M5 had accepted a run (`state: 'accepted'`), not whether it was still running.
- Source of main 30189f84: the poll answer (`state: 'running'`, `progress`) is used only by `remoteAttemptEnds` and then dropped; `peersInfo().reserved` showed only pr, peer, attemptId, state ('sending' or 'accepted'), sentAt, sentDuringPause, adoptedEpoch and deadlineScale.

## Seen before

Searched: peer attempt progress visibility | reserved rows | coordinator cannot see a peer run (seen-before.mjs and git log -S on LocalVerifyService.ts, 2026-12-14)
Found: 2026-11-20, #3470 (a helper machine keeps working while the coordinator restarts) added `peers.reserved` visibility fields and the peer's progress answer, using the answer only to judge a stalled run
Differs: shows that same answer on the row; no judgement changes

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 14 Dec 2026 05:21 PT: CONCUR on 29feb605 (diff 0ebf079b): busy and refused replies now clear poll data kept while run() was awaited, alongside import and abandonment; the queue-write failure is synchronous, stale replies are guarded, real peer progress is parsed and the display never drives a decision; the case covers progress, bare running and expiry. Source review only; diff check clean.
