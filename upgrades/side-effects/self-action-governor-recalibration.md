# Side-Effects Review — Self-action governor would-deny recalibration

**Version / slug:** `self-action-governor-recalibration`
**Date:** `2026-12-04`
**Author:** `echo (maturation build session, CMT-2541)`
**Second-pass reviewer:** `fresh reviewer subagent (see Second-pass review)`
**Change class:** `Change class: correction — corrects: CMT-2541 — surface: the guard on the agent's own session closes and account switches stops flagging a kept session's routine re-checks and every action after a restart as a runaway flood`

## Summary of the change

Tier 1 (revert restores the old behaviour exactly; the governor ships observe-only on every machine, so no action is ever blocked by it today). Size: 5 source/data files plus one new test file, about 140 changed lines of source. Effort: one design pass, no spec rounds.

The governor's own maturation bar is would-deny ≤1%; the live rows from 2026-11-20 to 2026-12-04 show 244 would-deny of 399 decisions (61.2%). Classified against the reap log, the evidence rows and the persisted snapshot, almost all of it was the governor misjudging legitimate actions, for three reasons, each fixed here:

1. **Restart carry ratchet** (`src/monitoring/selfaction/governor.ts`, rehydrate/flush/evaluate). The pre-restart window count was held as a scalar added on top of the bucket ring. It only aged out when no admission arrived for a whole window, it was re-persisted on every flush, and every unclean restart inflated it. Live snapshot: `external-hog-kill-breaker` window count 983 with zero admits ever; `feedback-execute` 160 in a window whose ceiling is 6, `feedback-factory-generated-defaults-heal` 984. Fix: the snapshot now stores the bucket ring (oldest first, plus the newest bucket's start time); rehydrate restores it and ages it by the elapsed time, so pre-restart admissions roll off when their own bucket does. A legacy scalar snapshot is deposited once into the current bucket (binds for at most one window). The unclean-exit pessimistic estimate (spec ADV7-2, including its non-zero floor) is kept and also lands in the current bucket; a clock that moved backwards contributes nothing (never a negative count). The `rehydrated-window` label ends when the newest restored bucket rolls off. Flush rolls every class's ring first, so an idle class ages too. `rehydratedCarry` becomes a label (for the `rehydrated-window` reason) and is no longer summed into the total.
2. **Observe self-feedback** (`nonAllow`). A would-denied action in observe was charged to the window, per-target map and lifetime counter, so one over-ceiling moment kept every later action over it. Enforce never charges a non-allowed action. Observe now uses shadow accounting: the would-deny counts as an admit for posture counters and the evidence row (it did run), but not toward any bound. A test asserts the observe would-deny sequence equals the enforce non-allow sequence for the same stream. A **demoted** class (an enforcing class knocked back to observe by the FD9 pool gate or a relief demote) keeps charging what runs past its ceiling, because that is real debt the class must carry when re-promoted (tested: re-promotion after a demoted burst does not admit a fresh burst).
3. **Age-kill per-session ceiling below the legitimate cadence** (`src/monitoring/selfaction/policies.ts`). The admit counts kill REQUESTS. A session the KEEP-guard holds is re-asked once per back-off (default 10 min = 6/h; 8/h observed live, because a restart clears the in-memory back-off). The ceiling was 5/h. It is now `AGE_KILL_PER_SESSION_CEILING = 12`: above the legitimate cadence and about 60x below the every-tick flood it exists for (~720/h). Every one of the 192 age-kill would-deny rows came while the class's true hourly total was under its total ceiling of 60.

4. **Per-target count was a lifetime count while active** (`evaluate`, found by the first focused test run). A per-target entry only reset after a full ttl with no charged hit, so a session legitimately re-asked every 10 minutes for hours crossed any per-session ceiling after a couple of hours, whatever the number. The policy table states the ceiling per window; the entry now resets one window after its first hit (and the window start is persisted across a restart, older snapshots falling back to the last hit, which only starts the window later). A flood is still held to N per window: tested over two hours (≤ 2 × 12 admits out of 1,440).

Also: each held evidence row now names its deciding layer (`context.subMechanism`), so future would-denies can be classified from the raw log (they could not be today: the rows carried no reason and `bySubMechanism` was lost on every restart). The sampling key is unchanged, so the ladder ratio is read the same way. `bySubMechanism` now survives a restart via the snapshot. The ladder's would-deny metric window goes from 30 to 7 days (`src/data/feature-ladders.json`): the evidence log rotates about every 3.5 days and keeps about two weeks, so a 30-day ratio was always `evidence-cut` and hidden; 7 days is also the brief's own "under 1% for 7 days" bar. Soak days and every other bar are unchanged.

Harmful classes stay caught: the every-5s age-kill re-ask flood is would-denied for all but 12 per hour (and in enforce, queued); the 2026-11-20 swap thrash (one swap every ~3 min for 70 min) is still would-denied by the 8-per-45-min total ceiling, which is unchanged.

## Decision-point inventory

- `SelfActionGovernor.evaluate` total-ceiling check — modify — the total is the ring only (no scalar carry on top).
- `SelfActionGovernor.nonAllow` observe branch — modify — would-deny no longer charges the window/per-target map.
- `rehydrate` / `flushSnapshot` — modify — the ring is persisted and restored with ageing.
- `age-kill-backoff` policy `perTargetCountCeiling` — modify — 5 → 12.
- `SelfActionGovernor.evaluate` per-target ceiling — modify — the per-target count resets one window after its first hit (was: only after a ttl with no charged hit).
- Maturation ladder `would-deny-rate` window — modify — 30 → 7 days.

---

## 1. Over-block

The governor is observe-only on every machine (no class is in enforce in fleet config), so nothing is blocked by it today. In enforce terms, this change removes over-blocking: kept-session re-asks, post-restart admissions and observe self-feedback no longer count as would-deny. Remaining over-block: an operator who sets `ageKillBackoffMinutes` below 5 would make a kept session re-ask more than 12 times an hour and trip the per-session ceiling; that is a would-deny signal in observe and a queue in enforce, never a silent drop.

---

## 2. Under-block

- An age-kill re-ask flood slower than one request every 5 minutes for a single session (≤12/h) is no longer flagged. Such a cadence is already paced and harmless (the request is a veto round-trip, not a kill), and the total ceiling (60/h, census-scaled) still bounds the class across sessions.
- After a governor restart, the pre-restart admissions now age out at their real time instead of sticking forever. A crash loop faster than the flush still accretes (leading-edge flush + the unclean floor), and the existing crash-loop test still passes; the count floor still holds across a mid-window bounce (tested both in the existing snapshot test and in the new file).
- A target flooding without a break gets at most its per-target ceiling per window (fixed window from the first charged hit, so at most 2 × N across a window boundary), and the class total ceiling still binds. Before, in enforce, it regained its ceiling about once per eviction ttl (60 min) after its last charged hit; in observe the would-deny charging made it look like a lifetime count. Where `windowMs` ≥ the 60-min ttl (age-kill and every 24 h class) the per-target bound is unchanged in effect. It is looser in the two classes whose window is shorter than the ttl: `respawn-crashloop` (3 per 30 min, was about 3 per 60+ min) and `proactive-swap-monitor` (3 per 45 min, was about 3 per 60+ min); their class totals (10 per 30 min, 8 per 45 min) still bind both. Spec `docs/specs/unified-self-action-backpressure.md` (Runtime horizon, CX2/SC-m3) is amended in this change to state the per-window ceiling; its own text already forbids a lifetime counter that bricks a long-lived controller. For age-kill this is 12 per session per hour against a ~720/h flood.
- Observe shadow accounting means that, at the moment an operator flips a class to enforce, the window holds only the actions enforce would have admitted. For at most one window after the flip, enforce could admit up to the ceiling fresh. The flip is per class, operator-made, and the window is ≤24 h.

---

## 3. Level-of-abstraction fit

Right layer: the defects are in the governor's own accounting and its policy table, and the fix stays there. The per-controller give-up mechanisms (the age-kill back-off and P19 breaker, the swap monitor's own brakes, the executor's caps) are untouched and still bind on their own.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change has no new block/allow surface.

The governor runs observe-only (records would-verdicts, always allows). The change corrects what the signal measures. Enforce-mode authority is unchanged in structure (deterministic count/rate floors, the FD5 safety-guard-on-irreversible-action exception); its numbers are recalibrated from live evidence.

---

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The per-session ceiling is an existing deterministic capacity floor (an invariant: "no session is asked to be killed more than N times an hour"), recalibrated.

---

## 5. Interactions

- **Shadowing:** the governor admits before the ReapAuthority funnel and the swap sink; in observe it always allows, so nothing downstream is shadowed.
- **Double-fire:** none — accounting only.
- **Races:** flush now rolls each ring; flush and evaluate both run on the governor's single-threaded event loop, as before.
- **Feedback loops:** this removes one (observe charging would-denied actions to its own window).
- **Maturation ladder:** the would-deny metric becomes readable (7-day window). Rows from before this ships are still in that window for 7 days, so the bar stays unmet until they age out; that is the intended measurement period.
- **Ratchet test** (`tests/unit/self-action-convergence.test.ts`) models the controllers' own brakes, not the governor's ceilings; the registry's `perTargetBoundK` for age-kill (5) describes the P19 breaker model and is unchanged.

---

## 6. External surfaces

- `GET /self-action-governor` `windowCount` now reads the ring only (it no longer adds the stale carry), so the numbers drop to real values. No field added or removed.
- `logs/feature-evidence.jsonl` held rows gain `context.subMechanism`. Readers match on `featureId` + `kind`; extra context keys are ignored.
- `.instar/state/self-action-governor.json` gains `buckets`, `bucketStartMs`, `bySubMechanism` per class. An older build reading the new file ignores them and falls back to its old scalar path; the new build reading an old file deposits the scalar once.
- No operator-facing actions.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — the change is inside the governor's accounting and a ladder data file; no screen moves.

---

## 7. Multi-machine posture

Machine-local by design: the governor bounds self-action on the hardware it runs on (its snapshot and counters are per machine, and the ladder reads each machine's own evidence file). Pool-shared classes keep their existing coherence advert of the per-class mode, which this change does not touch. No user-facing notices added, no durable state that follows a topic, no URLs.

---

## 8. Rollback cost

Pure code and data change — revert and ship a patch. The snapshot's new fields are ignored by the old build, which then rehydrates the scalar it always did (one window of possibly inflated observe would-denies, no blocking since classes are observe-only). No migration, no agent repair, no user-visible regression.

---

## Conclusion

The 61% would-deny rate was the governor misjudging legitimate actions (restart carry, observe self-feedback, a per-session ceiling below the reaper's own back-off cadence), not a policy that would deny most real work. The fix keeps every harmful class bounded (tested on both sides of each boundary with the live shapes), keeps the guard in dry run, and makes the would-deny metric readable and classifiable. The guard is neither turned off nor weakened without a replacement: its total ceilings, breaker, rate buckets, crash-loop accretion and mid-window count floor are unchanged; the one loosened number is justified by measured cadence with a 60x margin to the flood.

---

## Second-pass review

**Second reviewer (guard-semantics pass on the per-target window reset):** fresh general-purpose reviewer subagent (static read, 2026-12-04 15:53). Verdict: the reset is not a weakening that removes a protection that mattered (in enforce the old count was never a lifetime count; the flood stays ~60x capped; class totals bind; time-based so ADV3-M2 holds). Two document concerns, both resolved here: amend the CX2/SC-m3 paragraph of the governing spec, and name the two classes (respawn-crashloop, proactive-swap-monitor) where the per-target bound actually loosened. Concurred on everything else, including the Change class line.

**Reviewer:** fresh general-purpose reviewer subagent (static read, 2026-12-04 11:48)
**Independent read of the artifact: concern → resolved**

Concerns raised and how each was resolved:
- Demoted classes stopped charging actions that ran (debt forgotten on re-promotion) → demoted now charges; test added.
- Backwards clock could write a negative count into the ring → `age` and `lost` clamped at 0; test added.
- `rehydrated-window` label outlived the restored data → label now ends when the newest restored bucket rolls off.
- No test pinned the ADV7-2 floor → the legacy test asserts exactly 1 after the unclean bounce.
- Per-target ttl comment wrong in both modes → comment corrected (charged hits refresh; a flood regains its ceiling about once per ttl), noted under Under-block.
- Change-class surface was an internal metric → reworded to what a person experiences.
Reviewer confirmed: ring ordering and ageing, window-length and clock-ahead fallbacks, respawn-lane exclusion, unchanged enforce accounting, the 5 → 12 raise (total 60 and rate 120 still bound the flood), and that the new tests fail on the old code.

---

## Evidence pointers

- Live classification (2026-12-04, this machine): `logs/feature-evidence.jsonl*` governor rows (age-kill 192 held / 125 fired; swap 42 / 30; feedback-execute 10 / 0); `logs/reap-log.jsonl` age-limit events (107: 22 reaped, 85 kept; max 8 per session per hour, max 29 per hour total); `.instar/state/self-action-governor.json` (window counts 983 / 984 / 150 on classes with 0–1 admits).
- Tests: `tests/unit/self-action-governor-recalibration.test.ts` (new), `tests/unit/self-action-governor.test.ts`, `tests/unit/self-action-governor-snapshot.test.ts`.

---

## Repair after the first hosted run (2026-12-04 20:30)

Throughput's M5 replay of the exact PR head failed `tests/integration/self-action-governor-route.test.ts:131` (expected 1 would-deny, got 0). Three tests outside the original set hardcoded the old age-kill per-session ceiling of 5: that route test, `tests/unit/self-action-governor-anchor.test.ts:99` and `tests/unit/maturation-registered-features.test.ts:218`. All three now read `AGE_KILL_PER_SESSION_CEILING`; the route test also asserts the ceiling is 12 and checks the counters at the ceiling (0 would-deny) and one past it (1 would-deny). Test-only; the governor code is unchanged. A sweep for other tests reading governor counters or the age-kill class found no further hardcoded ceiling (the e2e alive test admits once; the age-kill-backoff integration test exercises the ledger, not the governor).

## Class-Closure Declaration (display-only mirror)

- **`defectClass`** — `unbounded-self-action`
- **`closure`** — `guard`
- **`guardEvidence`** — `{enforcementType: ratchet, citation: tests/unit/self-action-convergence.test.ts, howCaught: the convergence ratchet proves every registered controller settles under its own brake; this change touches the governor's accounting and one ceiling, not a controller's loop, and the age-kill controller's control-loop edge (request → KEEP veto → back-off re-ask), steady-state bound (one request per back-off per session) and settling brake (AgeKillBackoff + P19 breaker) are unchanged; tests/unit/self-action-governor-recalibration.test.ts pins both sides of the recalibrated ceiling}`
