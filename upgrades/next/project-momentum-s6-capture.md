# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

This adds slice S6 of Project Momentum step 1: capture at every turn end and stall wakes (docs/specs/project-momentum-registry-additions.md §6, §5.3). It is off by default.

- **`MomentumTurnEndQueue.ts`** is a machine-local durable queue. The Stop hook path appends one small line per turn end and never throws; a consumer drains it through a byte cursor that advances only after the turn's records are accepted, so a stop right after the hook loses nothing.
- **`MomentumStall.ts`** holds the pure rules: a turn is stalled when a runnable node with no live wait covering it shows no linked progress; unreadable progress is couldn't-check, never stalled; episodes, wake ids and check-backs.
- **`MomentumCaptureService.ts`**:
  - assesses each turn end against the project's tree, reading linked-source fingerprints (the node's PR or CI run, and the evidence of waits holding it) with the wait checks' deterministic readers;
  - writes a `momentum-freshness` record with the verdict and the next assessment time;
  - opens or extends a `stop-record` episode with a scrubbed excerpt (none when the scrubber reports an error or a cut) and a transcript checkpoint reference;
  - on the lease holder, wakes a stalled project once per episode through the Chief of Staff attempt path, with a durable `wake-intent` first, skips paused or parked projects, checks back one interval later, and retries a refusal no sooner than 30 minutes.
- **The Chief of Staff action gate** counts a fresh Momentum assessment as a fresh fold, so a Momentum wake isn't refused as lagging. Nothing else in the Chief of Staff changes, and with Momentum off the gate is unchanged.
- **Records.** `momentum-freshness`, `stop-record` and `wake-intent` are validated strictly, keep only known fields, and are server-only.
- **Wiring** lives in `src/server/projectMomentumCaptureRuntime.ts`. Only Claude Code topic sessions are captured in this slice; Codex capture comes in S7 (CMT-2416). <!-- tracked: CMT-2416 -->

## What to Tell Your User

Nothing changes yet. This is the part of the coming Project Momentum feature that notices, at the end of each turn, when a project has a step it could be doing but made no real progress, and nudges that conversation through the Chief of Staff's normal wake path. Paused or parked projects are left alone. It stays switched off until the rest is built and tested.

## Summary of New Capabilities

- Turn-end capture and stall wakes for Project Momentum, behind `projectMomentum.enabled` (off by default). No new routes.

## Evidence

- tests/unit/MomentumTurnEndQueue.test.ts: order, retry from the cursor across a restart, throwing handlers, corrupt lines, size caps.
- tests/unit/MomentumStall.test.ts: stall rules, couldn't-check, episodes, wake ids, check-backs.
- tests/unit/MomentumCaptureService.test.ts: freshness and stop records, scrubbed excerpts, a failed scrub, fingerprint baselines and progress, failed reads, incomplete unions, unaccepted writes; wakes once per episode with the intent first, check-back and retry, paused/parked/unreadable, refusal backoff, lease holder only.
- tests/unit/projectMomentumCaptureRuntime.test.ts: a Stop event from the current incarnation lands in the queue; stale incarnations, topic-less sessions and the off switch are dropped.
- tests/unit/cos-owner-pause.test.ts: the action gate takes the newer of the two ages; unreadable or absent freshness changes nothing.
- tests/unit/ProjectMomentumRecords.test.ts: the three server records validated strictly and refused from sessions.
