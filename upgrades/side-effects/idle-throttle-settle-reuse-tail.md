# Side-Effects Review — idle throttle settle gate reads the tick's capture

**Version / slug:** `idle-throttle-settle-reuse-tail`
**Date:** `2026-11-30`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (see below)`

## Summary of the change

Tier 1 (small, flag-gated, a revert fully undoes it). Files: `src/core/SessionManager.ts`, `tests/unit/idle-throttle-settle-gate-wiring.test.ts`, release note, ELI16, this artifact. Size: source diff +49/−31 in one file, and about 170 lines of tests. Effort: no spec rounds (Tier 1, driven by the 2026-11-30 feature maturation review's improve verdict), one build pass plus one revision from the second-pass review.

The dark-flagged idle throttle settle gate (`monitoring.idleThrottleSettleGate`, dev-agent live, fleet dark) used to take its own 45-row `capture-pane` on every idle tick. Under tmux saturation that call came back `indeterminate` (`max-inflight` or a killed timeout), so the gate wrote `error / pane-read-failed`, and with no row on the healthy path those errors were 100% of its evidence (31 of 31 over 14 days). The gate now reads the monitor tick's existing 80-row `rawTail`; the pure decision `nextIdleThrottleAction` already slices to the last `RATE_LIMIT_SETTLED_CAPTURE_LINES` (45) lines of capture text (44 pane rows plus the trailing newline), so for the same pane the decision input is the same lines. Two runtime differences remain, both disclosed. (1) The sample is taken earlier in the tick, before the awaited permission-resolver, prompt-detector and process checks: normally milliseconds, but each of those is capped only by the tmux call timeout, so under contention the gap can be seconds. If a session resumes inside that gap on the exact tick that crosses 20 s, the gate can hand it off once where the old re-read would have fallen through (the sentinel does not re-read the pane: it sends its notice, backs off, then nudges and verifies). (2) Contention now has one read that can fail and reset a settling throttle's clock (the tick's own capture, via the non-idle path) instead of two, so a throttle that stays on screen reaches its hand-off more reliably. The per-tick logic moved verbatim into a private `idleThrottleSettleTick(tmuxSession, pane, now)`. The tick never passes a null pane (a null capture is never idle-at-prompt), so the `pane-read-failed` row is now a defensive check only; it carries `context.cause: no-tick-capture` so it explains itself if a future caller ever reaches it. Consequence for the ladder: the harm metric can no longer record this failure, and the feature reads `no-opportunity` (it is `rare: true`) until a real throttle fires.

## Decision-point inventory

- `SessionManager` idle monitor → settle gate (`rateLimitedAtIdle` emit) — modify (input source only) — same pure decision, fed the tick's existing capture instead of a second one.

---

## 1. Over-block

No block/allow surface — over-block not applicable. The gate's only effects are holding a session out of the generic error nudge and idle-kill for a tick while a throttle settles, and emitting `rateLimitedAtIdle`. For the same pane both fire on the same lines as before; the two timing differences are covered in §2.

---

## 2. Under-block

No block/allow surface. On decision quality: the capture is now taken at the start of the tick rather than a few milliseconds later (after the prompt-detector and process checks). The settle rule compares captures across ticks, each taken at the same point in its tick, so the comparison stays consistent. A throttle line that appears in those milliseconds is seen on the next tick (the next poll), which is no later than the 20-second settle window requires anyway. Conversely, a pane that clears inside that gap is acted on from the earlier sample for that tick. An emit still needs the throttle on an unchanged pane across ticks for 20 s, so the only exposure is the single tick that crosses 20 s: if the session resumes between the capture and the gate on that tick, the gate hands it off once where the old re-read would have fallen through. The gap is normally milliseconds; the awaited checks inside it (prompt-detector capture, process check) are each capped by the tmux call timeout, so under contention it can be seconds. The RateLimitSentinel does not re-read the pane, so the cost of that rare case is one spurious throttle notice, a backoff, and a "continue" nudge that it then verifies. Accepted: the alternative keeps the extra tmux call that was itself adding to the contention. The other difference: previously either of two reads failing reset the settle clock (the second read by falling through, the tick's own capture by taking the non-idle path at the "session is active" branch). Now only the tick's own capture can, so a throttle that stays on screen reaches its hand-off more reliably under contention. It never adds a hand-off for a pane that did not stay unchanged for 20 s.

---

## 3. Level-of-abstraction fit

Right layer. The monitor tick already owns "one capture per session per tick" (the 2026-10-19 second-pass review consolidated the resolver and idle tail onto `rawTail` for the same reason: no second capture per tick). The gate was the remaining extra read. The decision stays in the pure `rateLimitDetection.ts` function; the RateLimitSentinel stays the authority for recovery.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.

The gate emits `rateLimitedAtIdle`, a signal the RateLimitSentinel owns recovery for. This change touches only where its input text comes from and what its evidence row says. No new authority.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The settle rule (throttle present, pane byte-identical for 20 s) is unchanged.

---

## 5. Interactions

- **Permission-prompt resolver, idle detection, prompt detector:** already read `rawTail` or their own captures; unaffected.
- **Single-flight coalescing:** fewer `capture-pane:45` calls means fewer slots taken against `tmuxMaxInFlight`, which slightly helps the other hot-path calls (including the liveness probe whose indeterminate results were coinciding with these failures).
- **Error-nudge path:** still does its own 45-row capture on the first idle tick; untouched.
- **Evidence rate-limit:** the error row keeps its one-per-session-per-hour limit.

---

## 6. External surfaces

- Evidence rows: the (now defensive) error row gains `context.cause: no-tick-capture`; the fired row drops `snapshotRead` (it was always `true` on a fire, since a fire needs a non-null pane). The maturation ladder reads only `featureId` and `kind`, so its metrics are unaffected.
- No route, config, message, or user-visible change. Fleet agents (flag off) run none of this code path; the capture helpers are untouched.

---

## 6b. Operator-surface quality

Not applicable: no operator surface touched.

## 6c. Delight the user

Not applicable: no screen a person sees.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**Machine-local by design.** The gate watches the tmux panes on the machine running the session; each machine's monitor watches its own sessions. Evidence rows already carry the `machine` field and land in that machine's log. No user-facing notices, no durable state (the settle map is in-memory), no URLs. No status surface changes.

---

## 8. Rollback cost

Pure code change: revert and ship a patch. No persistent state, no migration, no user-visible regression during the rollback window. Turning the flag off also disables the gate path entirely.

---

## Conclusion

The fix removes the failing call rather than retrying it, and keeps the decision identical for the same pane (test-checked, including the window edge), with the two timing differences disclosed in §2 (including the rare crossing-tick case, accepted). Its remaining error row is defensive and names its cause. Clear to ship once the focused tests pass and the second-pass reviewer agrees.

---

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent (fresh context, static read of the exact worktree diff, no author conclusions given), 2026-11-30
**Independent read of the artifact: concur**

Concurred on decision equivalence (`capture-pane -p -S -N` ends on the same bottom row, so `slice(-45)` of the 80-row and 45-row captures match), exact control-flow preservation, test validity, and the artifact's claims (RateLimitSentinel dedupe at `RateLimitSentinel.ts` `active.has` + `dedupeWindowMs`; the ladder filters only `featureId`/`kind`; nothing reads `snapshotRead`). Two points raised and resolved before commit: (1) the null-pane branch is unreachable from the tick, so the per-capture failure-tracking map was dropped (it cost a map write on every capture fleet-wide for a row that cannot fire) and the docs now say the row is defensive; (2) the new method was moved above the "(§A) hot-path dispatchers" comment it had split from its methods.

**Cross-family reviewer:** Codex (codex exec, read-only sandbox, no author context), 2026-11-30. Two rounds, both **concern**, all points addressed:
- Round 1: (1) the sample moved earlier in the tick; (2) a failed second read used to clear settle state, so "identical decisions / firing cannot rise" was too strong; (3) the equivalence tests did not assert expected actions or cover the window edge; (4) `slice(-45)` on newline-terminated text is 44 pane rows. Resolved by adding expected-action and 43/44-row edge cases to the tests and rewording the documents.
- Round 2: (3) and (4) confirmed resolved. Still open: the earlier-sample gap has no millisecond bound (it spans awaited checks capped only by the tmux timeout); "no read fails" was too broad (a failed tick capture still resets the settle clock through the non-idle path); and "at most one emit per settled episode" was wrong (an unchanged pane re-arms after an emit). Resolved by documenting the gap's real bound and the rare crossing-tick mis-hand-off as an accepted cost (§2), the one-read reset, and the unchanged repeat-emit bound with sentinel dedupe (Class-Closure). Codex also noted that the source-text test checks the call site syntactically rather than driving the monitor loop; accepted, since the routing it guards is one line and the decision paths are covered by the direct method tests.
- The Claude reviewer above concurred on each revision (trees 9a0b8018, d10d928a, 2487952f) and on the final tree.

---

## Evidence pointers

- `tests/unit/idle-throttle-settle-gate-wiring.test.ts`, `tests/unit/idle-throttle-settle-gate.test.ts`.
- Field: `logs/feature-evidence.jsonl` on the development agent: each `pane-read-failed` row (for example 2026-11-30T05:00:29.340Z, 06:45:20.590Z, 09:15:59.628Z) sits within 20 ms of several `indeterminate-probe-kept-session` rows for other sessions; `bounded-call-timed-out-and-killed` rows on `capture-pane` and `has-session` in the same period show tmux saturation.

---

## Class-Closure Declaration (display-only mirror)

- **`defectClass`** — `unbounded-self-action`, declared **not applicable** (`closure: n/a`).
- **Reason:** this change adds and modifies no self-triggered action. The only action on this path, `emit('rateLimitedAtIdle')`, keeps its exact trigger (a throttle settled for 20 s, tracking cleared on emit) and its consumer (the RateLimitSentinel, which dedupes re-emits via `active.has` and `dedupeWindowMs`). Only the input text's source changes (to the same lines the old capture returned, sampled a few milliseconds earlier), and one tmux call per idle tick is removed. The bound is unchanged from before: while a throttled pane stays unchanged, the gate emits at most once per 20 s settle period per session (tracking clears on emit, so an unchanged pane re-arms and emits again), and the RateLimitSentinel dedupes those repeats. Rate differences: contention now has one read that can restart the settle clock instead of two, and the rare earlier-sample case described in §2 can produce one hand-off on the crossing tick. No hand-off is ever added for a pane that did not stay unchanged for 20 s. The repo's own detector agrees: `addedDiffIntroducesSelfAction` (scripts/lib/self-action-detect.mjs) returns false for this diff. This emit is not registered in `src/testing/selfActionRegistry.ts`, so no convergence-ratchet guard is claimed for it.
- Not an agent-authored-artifact defect (no prompt, hook, config, skill or standards text): a code-path defect in a monitor read.
