# Side-Effects Review — promise escalation fixes (CMT-2821)

**Version / slug:** `promise-escalation-fixes`
**Date:** `2026-12-10`
**Author:** `Echo (helper build for CMT-2821)`
**Second-pass reviewer:** fresh non-author reviewer helper of Echo Bugs, CONCUR 21:34 PT 10 Dec 2026

## Summary of the change

A 6 December audit found three faults in PromiseBeacon's follow-through on open commitments.

1. The epoch was never set. `PromiseBeaconConfig.getSessionEpoch` existed, and the beacon uses it to tell a restarted or replaced session from the one that made the promise, but `src/commands/server.ts` never passed it. Commitments were also never stamped with `sessionEpoch` unless a caller sent one. The epoch checks were dead code. Fix: server.ts defines `sessionEpochForName` (the running session's `claudeSessionId` by tmux name, the identity `routes.ts` already matches `commitment.sessionEpoch` against), passes it as `getSessionEpoch`, and gives `CommitmentTracker` a new optional `resolveSessionEpoch(topicId)` (topic to bound session to epoch). `record()` stamps that epoch when the caller gave none.
2. Every revive was recorded as failed. `resolveInFlight` confirms a revive only when a live session has a NEW epoch. With no epoch source the epoch was always null, so every in-flight revive fell to `revive-failed`. Separately, `fire()` returned after `escalate()` without re-arming, even though escalate's hold and spawn paths say "caller re-arms", so the in-flight result was only decided after a server restart. Fix: the caller re-arms with a minimum delay of max(reviveSettleMs, minEscalationIntervalMs), so a dry run or backoff hold cannot spin, and the pending/failed re-arm uses reviveSettleMs as its minimum. When no epoch source is wired at all, a live session bound to the topic after the settle window counts as confirmed, and the stamped epoch is kept.
3. There was no output cap. `sweepExternalBlocks` raised one operator Attention item per stale commitment, with no bound. Fix: at most `maxUserOutputPerSweep` (default 3, configurable as `promiseBeacon.maxUserOutputPerSweep`) are surfaced per sweep. The rest are held, which means no dead-letter stamp, so the next sweep surfaces them. The held count is logged and emitted as `sweep.output-held`.

Files: `src/monitoring/PromiseBeacon.ts`, `src/monitoring/CommitmentTracker.ts`, `src/commands/server.ts`, plus tests in `tests/unit/PromiseBeacon-escalation.test.ts`, `tests/unit/promise-beacon-external-block-governor.test.ts`, `tests/unit/CommitmentTracker.test.ts`, and the new `tests/unit/promise-beacon-session-epoch-server-wiring.test.ts`.

## Decision-point inventory

- Beacon session-loss detection (`fire`, escalation on): modify. It now receives a real epoch, so re-epoched and fully-gone detection can fire.
- Beacon legacy session-loss (`fire`, escalation off): pass-through, unchanged code, but now live (see §2).
- `resolveInFlight` confirm/fail: modify. Adds the no-epoch-source confirm and keeps the stamp when no epoch is known.
- Post-escalate re-arm: add.
- `sweepExternalBlocks` surfacing: modify. Adds the per-sweep cap.
- `CommitmentTracker.record` epoch stamp: add (fallback only; a caller value wins).

## 1. Over-block

The cap can delay an operator notice by one sweep (default 1 hour) per 3 items ahead of it. Nothing is dropped. Dry-run and output-off paths do not count against the cap.

## 2. Under-block

The real risk was the opposite of a block, and it is closed in this change. With the epoch live, the escalation-OFF legacy branch (`transitionViolated(c, 'session-lost')`) would have become reachable: a routine resume that rotates `claudeSessionId` while a successor session carries the conversation would close a live promise as session-lost. Escalation is off on the fleet, so this would have hit every agent. The beacon now has `legacyEpochViolation` (default true, so the class contract and its existing tests hold) and the server passes false, so with escalation off the epoch changes nothing: same behaviour as before this change. Turning that rule on is a separate decision. With escalation on (development agents only), a re-epoched but live session tries a revive, the server refuses it while a live session is bound, and the commitment gets honest Rung-2 status. Test: "escalation OFF with legacyEpochViolation false (the server setting) → a resumed session does not close the promise"; the wiring test pins `legacyEpochViolation: false`.

The epoch is read from `claudeSessionId` only. A revived session whose id is not yet bound by the time of the next check resolves as failed after settle plus grace. In practice the re-arm lands at least 2 minutes after the spawn, so the hook has usually bound the id by then.

## 3. Level-of-abstraction fit

Yes. Identity comes from the composition root (server.ts), the same place every other beacon dependency is wired. The stamp sits beside the existing `ownerMachineId` creation-time fallback in `record()`. The cap sits inside the one sweep that produces the output.

## 4. Signal vs authority compliance

- [x] No — the epoch is a signal consumed by the existing beacon decision points; the cap only delays output.
- [ ] No — this change has no new block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context.
- [ ] ⚠️ Yes, with brittle logic — STOP.

## 4b. Judgment-point check

No new heuristic. The epoch comparison is an identity equality check, and the cap is a fixed bound.

## 5. Interactions

- `routes.ts` window runtime registry: it matches `sessionEpoch` against running sessions' `claudeSessionId`. New commitments now carry it, so `running` can read true where before it was always false. That is more accurate.
- `requestRevive` (server.ts): unchanged. It refuses while a live session is bound to the topic.
- `schedule()` gains an optional `minDelayMs` (default 1 s, the old value). Existing callers are unchanged.
- `getSessionEpoch` scans `listRunningSessions()` once per beacon fire, the same cost as the existing `liveSessionCountForTopic`.

## 6. External surfaces

A new optional config key, `promiseBeacon.maxUserOutputPerSweep`, and a new beacon event, `sweep.output-held`. All user-facing beacon output is still behind `userOutputEnabled` (off by default).

## 6b. Operator-surface quality

Not applicable: no dashboard, approval page or grant form is touched.

## 7. Multi-machine posture

Machine-local by design. The epoch is a fact about this machine's running sessions. A commitment replicated to another machine carries its creator's epoch, and the beacon there only acts when it owns the topic (the existing speaker election and ownership gates are unchanged).

## 8. Rollback cost

Revert the commit and ship a patch. Commitments stamped in the meantime keep a `sessionEpoch` field, which the old code ignores because it has no epoch source. No migration.

## Conclusion

Three small, separate fixes, each with tests on both sides of its boundary. The one open question is the legacy escalation-off branch now being live (§2). It is flagged for the reviewer rather than changed here, because it is the spec's stated behavior.

## Second-pass review

**Reviewer:** fresh non-author reviewer helper of Echo Bugs, briefed without secrets, read-only — CONCUR, no named harm (21:34 PT Thu 10 Dec 2026). Checked: every name at the new server.ts lines is in scope (sessionManager 8274, telegram 10241, promiseBeaconCfg 19576, same function block); escalation-off agents unchanged via legacyEpochViolation false; re-arm waits at least 30 s / 120 s and schedule() clears the old timer, so no spin; held sweep items carry no dead-letter stamp and surface next sweep; new options optional. Notes, none holding: a cap of 0 would hold every external-block item; with escalation on and no stamped epoch the revive fallback leaves the epoch unset.

## Evidence pointers

- `tests/unit/PromiseBeacon-escalation.test.ts`, describe "CMT-2821 promise escalation fixes".
- `tests/unit/promise-beacon-external-block-governor.test.ts`, describe "per-sweep output cap (CMT-2821)".
- `tests/unit/CommitmentTracker.test.ts`, describe "record() stamps the creating session epoch (CMT-2821)".
- `tests/unit/promise-beacon-session-epoch-server-wiring.test.ts`.

## Class-Closure Declaration

Defect class: unbounded-self-action. Closure: guard (ratchet), cited at tests/unit/self-action-convergence.test.ts.
How it is caught: the PromiseBeacon re-arm after a revive or escalation is bounded by maxEscalationAttempts (default 3) and maxEscalationSpawnsPerTick (default 1), and spaced by max(reviveSettleMs, minEscalationIntervalMs). User-facing external-block items are capped at maxUserOutputPerSweep (default 3) per sweep; the rest are held for the next sweep, not dropped. The beacon's notify and cadence controllers are registered (promise-beacon-notify, promise-beacon-internal-cadence) and ratcheted by the self-action convergence test.
