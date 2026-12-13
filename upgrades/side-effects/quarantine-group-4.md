# Side-Effects Review — A late standby check still schedules the next one

**Version / slug:** `quarantine-group-4`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: a late PresenceProxy check skipped scheduling the next tier, ending the watch silently; two e2e files flaked on fixed time windows — surface: PresenceProxy tier scheduling after Tier 1 and Tier 2, tests/e2e/presence-proxy.test.ts, tests/e2e/documents-link-boundaries.test.ts`

Tier 1, reversible. One small source change (five scheduling sites in one file) and two test files. Tests are authored but not run by the author.

## Summary of the change

In `PresenceProxy`, after Tier 1 (normal, post-ack suppressed, and recovery-suppressed paths) and after Tier 2 (normal and recovery-suppressed paths), the next tier was scheduled only when its mark was still in the future. A late check therefore scheduled nothing. Each of these five sites now schedules the next tier with a delay of zero or more. The test changes: the presence-proxy file's local wait helper stretches by the shared load scale (never shorter than asked) and gains a regression case for a late Tier 1; the documents file's two link-expiry cases use a load-scaled link window and wait to the expiry the server returned.

## Decision-point inventory

- `PresenceProxy.fireTier1` (three exits that schedule Tier 2) — modify — schedule Tier 2 at once when its mark has passed.
- `PresenceProxy.fireTier2` (two exits that schedule Tier 3) — modify — schedule Tier 3 at once when its mark has passed.
- `assessTier` build-heartbeat suppression — unchanged — it keeps its future-only rule, since scheduling at once there would re-check while the heartbeat is still recent.

## 1. Over-block

Nothing is blocked by this change. It only adds checks that were previously dropped.

## 2. Under-block

A check that runs late still sends its own message before the next tier runs, so after a long sleep the user can see the first check and the 2-minute update close together. That is the existing message set arriving late, not new content. The Tier 3 recheck cap and the per-topic rate limit still bound the total.

## 3. Level-of-abstraction fit

The fix sits where the schedule decision is made, in the same functions, and uses the existing `scheduleTier`, which already refuses a cancelled or missing state.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.

The standby messages are signals to the user. Nothing here gains authority to act on a session.

## 4b. Judgment-point check

No new judgment. A time comparison that dropped work now clamps the delay at zero.

## 5. Interactions

- `scheduleTier` returns early for a cancelled state, so an agent reply during a late check still stops the chain.
- `fireTier` skips a tier while another check for the same state is in flight; the next tier is only scheduled after the previous one returns, so a zero delay does not overlap.
- No loop: Tier 3 reschedules itself only with the recheck delay, capped by the recheck limit.
- Unit suites with fake timers advance time in whole steps, so their tiers run on time and keep their current behaviour.

## 6. External surfaces

User-visible only in the late case: the 2-minute update and the 5-minute stall check now arrive instead of never arriving. No routes, config or stored state change.

## 7. Multi-machine posture

Machine-local. Each machine's watcher schedules its own timers; nothing is replicated.

## 8. Rollback cost

Revert the commit and ship a normal patch. No state migration.

## Conclusion

A small correction that restores the stated intent of the code ("Tier 3 is still scheduled below in every branch") and removes the cause of the presence-proxy test's repeated stall-check failures, plus two load-scaled time windows in the documents test.

## Screen

Screen by Turns on this exact code tree: tests/unit/PresenceProxy*.test.ts and every tests/unit file importing src/monitoring/PresenceProxy, tests/e2e/presence-proxy.test.ts, tests/e2e/documents-link-boundaries.test.ts, lint and tsc.

## Screen

Group screen run-522 (Mini, cars 29-32) green on the car as concurred. Since then one change only: the fixed-wait-ok marker comment on the 3.5 s stub line in tests/e2e/presence-proxy.test.ts, added so car 40's ratchet accepts the car; no code changed. Restacked on main 44a47f37.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 7a8a7ee7-9c02-45f0-8c53-c27ad650944f, harm-only, one round: "This delay is part of the regression scenario ... The explicit fixed-wait-ok marker documents the necessary 3.5-second wait and is the right ratchet exception."
