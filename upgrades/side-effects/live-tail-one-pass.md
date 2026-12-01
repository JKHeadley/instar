# Side-Effects Review — live tail sends one pass at a time

**Version / slug:** `live-tail-one-pass`
**Date:** `2026-11-29`
**Author:** `echo`
**Second-pass reviewer:** `independent general-purpose subagent (see the Second-pass review section)`

## Summary of the change

`LiveTailSource` (src/core/LiveTailSource.ts) is the lease holder's copier: every `liveTailPushRateMs` (5 s by default) a timer in `server.ts` calls `pushTick()`, which walks every known topic and sends each topic's new conversation lines to every standby machine as one signed request per topic. Nothing stopped a new tick from starting while the last pass was still running. On a slow holder (the Studio at 99% CPU) or with a slow peer, passes overlapped, and two passes sent signed requests to the same standby at once. Those arrived out of order and were refused as replays. Mama's security log showed 259 Studio refusals in 25 s (2026-11-29 23:12:10–35Z), and the Studio's log named Mama 104 times in that window, 101 of them from the live-tail transport. The refused topics backed off and retried on later ticks, adding more traffic: a feedback loop. Overlapping passes could also flush the same topic twice at once and race on its sequence counter.

The change adds guard 4, one pass at a time. A cadence tick that finds a pass running is skipped (and counted). A forced pass (the planned handoff calls `pushTick({ force: true })` through `handoffSentinelBootWiring.ts:82`) is never skipped: it waits for the running pass in `flushAll`, then runs its own. Files: src/core/LiveTailSource.ts and tests/unit/LiveTailSource.test.ts (four new tests).

Tier 1 (one module, fully undone by a revert). Size: 2 files, about 60 lines of source and 70 of tests. Effort: one build pass, no spec rounds, first commit attempt.

## Decision-point inventory

- `LiveTailSource.pushTick` — modify — skips a non-forced tick while a pass is running; a forced tick waits (scheduling only; it never blocks a message, a user or another component).
- `LiveTailSource.flushAll` — modify — waits for a running pass before starting (the handoff path keeps its force semantics).

---

## 1. Over-block

No block/allow surface. The only thing skipped is a cadence tick, while the previous pass is still sending. The next tick picks up whatever changed, because each topic's version and streamed prefix are unchanged by a skip. A skipped tick delays a standby's copy by at most one interval beyond the running pass, which the old code also did when a pass was slow (worse, since its stacked passes refused each other).

---

## 2. Under-block

No block/allow surface. Out-of-order arrivals from OTHER concurrent senders to the same peer (the lease hedge's parallel ropes, desktop calls) are untouched. CMT-103 (the anti-replay sender retry, PR due 2026-11-30) handles those by retrying a signed refusal once. This change removes the live-tail transport racing itself, the bulk of the 2026-11-29 traffic.

---

## 3. Level-of-abstraction fit

Right layer. The overlap is created by the source's own cadence (a fixed interval with no in-flight check), so the source is the right place to serialize its passes. The transport stays one-request-per-flush. A per-peer serializer in the transport would also serialize, but would leave the handoff and cadence passes racing on per-topic sequence accounting, which lives in the source.

---

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

It only orders the source's own work; it decides nothing about messages, sessions or agents.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. "Do not start a second pass while one is running" is an invariant of a single sequential copier, not a judgment between live signals.

---

## 5. Interactions

- **Shadowing:** none. The version gate, failure backoff and content cap (guards 1–3) run inside a pass exactly as before.
- **Double-fire:** removed. Before, a handoff `flushAll` could run alongside a cadence pass and flush the same topic twice concurrently. Now it waits.
- **Races:** the guard is a single in-process promise. A pass that throws (for example, an unreadable topic history) clears the guard in `finally`, so the next tick runs (tested).
- **Feedback loops:** this breaks one. Overlapping passes created out-of-order refusals, whose retries created more overlap. With one pass at a time, a slow peer slows the copier instead of multiplying its requests.
- **Handoff:** the sentinel's flush op calls `pushTick({ force: true })` (`handoffSentinelBootWiring.ts:82`). A forced tick is never skipped: it waits for a running cadence pass, then sends its own final copy, so the manifest it builds reflects the final sequences. The wait is bounded, but by the sum over that pass's topics of the transport's per-request timeout (30 s each against a dead peer), not by one timeout. Before this change the forced pass ran alongside instead and paid only its own cost. Nothing can hang forever: every fetch has its own abort timeout. `HandoffSentinel` holds `inProgress` throughout, as it already did for a slow flush.
- **Direct `flushTopic` calls** bypass the guard. No caller in src/ makes one (only `flushAll` does); its doc comment now says so.

---

## 6. External surfaces

- Other machines see fewer signed live-tail requests and no self-inflicted replay refusals. The request format is unchanged.
- No operator-facing actions. A log line is written on the first skipped tick of each slow period and every 60th after: "push tick skipped: the previous pass is still running (N in this slow period, M in all)".
- No persistent state.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — internal scheduling of the standby copy; nothing a person sees moves.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Replicated by design: this is the replication path itself (holder to standbys over the live-tail transport). The guard is per-process on the holder, which is correct: only the lease holder runs passes, and only one process holds the lease. No user-facing notices, no durable state, no URLs. No status surface changes.

---

## 8. Rollback cost

Revert the commit and ship as the next patch. No data migration; no persistent state. During a rollback window the old overlap returns, which only costs extra refused requests, not lost data (a refused flush is retried).

---

## Second-pass review

Not required by the high-risk list (no messaging block/allow, no session lifecycle, no gate). Run anyway under the Chief of Staff's pre-queue rule 7: an independent read-only reviewer on the exact tree, given the diff and the background but not my conclusions (2026-11-29 15:37 PST).

Reviewer response: Concern raised, then resolved.
1. BLOCKING: the handoff calls `pushTick({ force: true })`, not `flushAll`, so the first version skipped the handoff's final copy while a pass ran. Fixed: a forced tick is never skipped and waits in `flushAll`. New test "a FORCED tick (the handoff path) is never skipped: it waits, then sends its final copy". It fails on the first version (0 instead of 1).
2. Docs named the wrong handoff entry point. Fixed in this artifact, the release note and the ELI16.
3. The handoff wait is bounded by topics × per-request timeout, not one timeout. Stated in §5 above.
4. The skip log went quiet after the first slow period. Fixed: the count resets when a pass completes, so each slow period logs.
5. `flushTopic` bypasses the guard. Documented on the method; no caller in src/ uses it directly.
The reviewer found correct: no two passes can run at once, including two forced callers waiting together; a throw clears the guard; and the tests hold the pass and measure concurrency correctly.

**Reviewer:** independent general-purpose subagent, read-only, 2026-11-29 15:37 PST
