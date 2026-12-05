# Side-Effects Review — Machine coherence: sustained agreement before close, reopen counted by disagreement

**Version / slug:** `machine-coherence-reopen-bar`
**Date:** `2026-12-04`
**Author:** `echo (session echo-maturation-machinecoherence-fix)`
**Second-pass reviewer:** `independent reviewer subagent (see below)`
**Change class:**
`Change class: correction — corrects: CMT-2635 — surface: the machine coherence guard no longer closes and re-opens the same version disagreement every few minutes, and the maturation ladder's reopen bar now measures real recovery`

## Summary of the change

Tier 1 (a revert fully undoes it; the guard stays dev-gated dark on the fleet). Size: 8 committed files plus the trace (3 source/registry, 2 test, 3 docs), about 450 lines, most of it tests and docs. Effort: one design pass, no spec rounds (Tier 1).

The 2026-12-02 maturation review found the guard's ladder numbers passing while its behaviour was flapping. Grading `logs/machine-coherence.jsonl` on this agent (2026-11-20 to 2026-12-04) shows 387 opens, 370 of them within 2 minutes of a `restored` close, and in **all 367** pairs whose earlier rows were known, the "restored" episode and the new one were about the same key with different values. Root cause: a skew row's identity is `dimension|key|machine=value,...`. When one machine moved to another version while the pool still disagreed, the old identity vanished from the confirmed set, the manager counted that as a clean tick, closed `restored` after `resolveTicks` (90 s), and opened a fresh episode on the next tick. The reopen damper matched exact identities, so it never fired; the ladder's reopen-share (2.3%) measured nothing.

Changes in `src/monitoring/machineCoherenceEpisodeManager.ts`:
1. **Same-disagreement shift.** A confirmed row whose `dimension|key` matches an open episode row but whose identity differs replaces that row in the episode (logged `row-shift`, not narrated). Any pending fix is invalidated (its target values changed).
2. **Sustained agreement.** A `restored` close needs `resolveTicks` clean ticks AND the clean run to last `resolveHoldMs` (new knob, default 15 min). A raw (not yet confirmed) divergence on an episode key also counts as not-clean. The clean clock resets on any recurrence, suspension or close.
3. **Reopen by disagreement.** `findReopenTarget` matches `dimension|key`, newest close first, inside `reopenWindowMs` (unchanged 60 min).
4. **Log.** `open` and `reopen` rows carry `episodeStart: true`; `reopen` rows also carry `sameDisagreement: true` and `sinceCloseMs`.

`src/monitoring/MachineCoherenceSentinel.ts`: `resolveHoldMs` resolved config field (default 900 000).

`src/data/feature-ladders.json` (fleet rung only): `episodes-opened` counts `episodeStart` rows (threshold 100 → 10, minSamples 10); `reopen-share` = reopens / all starts (`where {t:reopen, episodeStart:true}`, `of {episodeStart:true}`), threshold stays 20%, minSamples 50 → 10; `give-up-share` counts `cap-giveup` rows marked `episodeBar: true` (also new) over all starts, minSamples 10, so old unmarked give-ups never count against the new denominator. The registry's `tracking.plan` stays under the reader's 400-character limit (a longer plan makes `parseLadderRegistry` refuse the whole file and nulls every feature's ladder; the ladder test now goes through that reader). Old rows lack `episodeStart`, so the 14-day window fills only with evidence from the corrected logic. The ladder's evidence bar is deliberately weaker (opens 100 → 10, sample floors 50 → 10). Thresholds came down because, without the flapping, the real episode rate on a 5-machine pool is ~17 fresh opens + ~10 reopens in two weeks; a bar of 100 would never be met by a healthy guard. The rung's advance stays `kind: code`: nothing here makes the guard default-on.

## Decision-point inventory

- `MachineCoherenceEpisodeManager.reconcile` close decision — modify — needs sustained, key-level agreement.
- `findReopenTarget` — modify — key-level match.
- Maturation ladder fleet bar for `monitoring.machineCoherence` — modify — reads corrected starts.
- No block/allow decision on messages, sessions or actions.

---

## 1. Over-block

No block/allow surface — over-block not applicable. The nearest analogue: an episode now stays open up to 15 minutes longer after a real heal before its resolve note. Its narration is calm-class and silent for patch skews; a loud item's "restored" note arrives 15 minutes later than before. Acceptable: the earlier note was frequently false.

---

## 2. Under-block

No block/allow surface. Known limits (raised by the second pass, accepted and stated):
- **Release cadence.** Version, manifest and protocol each have a single key. A new release that starts rolling within 60 minutes of the previous one converging counts as a reopen of the old item (one "divergence is back" append, and it moves the reopen latch). That is what the requested definition says: the machines did not stay in agreement for an hour. If it holds the ladder for release cadence alone, the review reads the `sinceCloseMs` field on reopen rows to tell the cases apart.
- **Flag rows under M6.** During a version skew, M6 removes flag rows from both the confirmed and the raw lists. A flag episode whose suppression lasts over 15 minutes can still close `restored` without observed agreement. This is still much better than the old 90 seconds, and the version episode stays open for the duration.
- **Escalation.** Episodes now last through a rolling version split, so the "still divergent after 24h" append can fire on dev agents where it never did. That is honest. An episode held open only by a raw divergence also escalates (the raw-hold path runs the escalation check). The raw-hold path does not run `verifyPendingFix` or the derived stall/flap escalations: an executing fix waiting on a not-yet-confirmed new row is judged once that row confirms, and the stall/flap raises resume on the next confirmed tick.

Other residual misses: a disagreement that clears for 15+ minutes and returns after the 60-minute reopen window is a fresh open, which is correct by definition. A disagreement that alternates between two keys counts as two distinct episodes. The in-memory clean clock restarts on a server restart, which can only delay a close, never cause a false one.

---

## 3. Level-of-abstraction fit

Right layer: the episode manager owns episode lifecycle; the evaluator's row identity (values included) is still right for narration and fix proposals, so it is left alone and the manager compares at the disagreement level. The ladder change uses its existing flat `where/of` matcher via a shared marker field rather than adding new matcher syntax.

---

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

The guard is signal-only (raises, appends, resolves attention items; never blocks or restarts). This change reduces its signal volume and makes its measurement honest.

---

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. "Same dimension and key" is an enumerable identity (the disagreement), and the 15-minute hold is a tunable floor on an existing deterministic close rule.

---

## 5. Interactions

- **Shadowing:** the shift runs before the suspend check, so the participant set used for suspension is the current one (a machine that joined the version split is checked for reachability). The manifest-changed close path is unchanged (raw rows never carry a retired key).
- **Double-fire:** a shift emits no narration; the calm-alerting anchors, stall ceiling and flap brake are keyed by `dimension|key` already and are untouched. The per-day cap and cap-giveup now fire far less often, which is the intent.
- **Races:** single-threaded tick; durable file write as before.
- **Feedback loops:** fewer closes → fewer reopen appends → fewer flap-brake fires. The `reopenLatch` still bounds true flapping.
- **Pending fix:** a shift invalidates a not-yet-executed fix (same rule as a join); an executing fix is exempt, as before. Verification of an executing fix now judges the disagreement (dimension and key), so a key that is still divergent under new values reaches the honest "the fix didn't take" note instead of being cleared silently as "row gone" (second-pass finding; test added).
- **Calm gate dark:** the raw-row hold reads `rawRows`, which the sentinel always supplies, so it also changes the legacy calm-dark path. The `rawRows` doc comment now says so.

---

## 6. External surfaces

- Other agents / install base: the guard is dark on the fleet; dev agents see fewer, longer episodes and fewer silent appends.
- Persistent state: `logs/machine-coherence.jsonl` gains `row-shift` rows and three fields; the durable episode file shape is unchanged (row identities are rewritten in place).
- `GET /pool/machine-coherence`: counters unchanged in shape; `episodesOpened` drops.
- Maturation ladder: the fleet rung's numbers restart from corrected evidence (it will show "not enough samples" until ~10 corrected episode starts exist).
- Operator surface: no operator-facing actions added.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local BY DESIGN, unchanged: every machine evaluates and logs its own episodes; only the elected raiser narrates (one voice, unchanged). The ladder reads this machine's log. No new durable cross-machine state, URLs or status routes; `/pool/machine-coherence` keeps its existing scope.

---

## 8. Rollback cost

Revert the commit (no migration: old code reads the same episode file; the extra log fields are ignored). For a partial live back-out without a release, `monitoring.machineCoherence.resolveHoldMs: 0` removes only the 15-minute hold; the same-key shift, the raw-row hold (which runs whether or not the calm gate is on) and the key-level reopen remain until a revert.

---

## Conclusion

Safe to ship as a Tier-1 correction. It removes a false "restored" path and makes the ladder bar measure recovery. The guard is not moved toward default-on here.

---

## Second-pass review (if required)

**Reviewer:** independent second-pass subagent
**Independent read of the artifact: concur**

The core logic is correct. The same-key shift runs before `survivingIds` is computed, so a moved version keeps the episode open and is not treated as a join. The clean clock resets on every not-clean path: skew present, raw hold, suspend and close. The hold needs both `resolveTicks` and `resolveHoldMs`. Reopen matching uses `dimension|key`, newest close first. `LadderEvidenceReader` counts `where` and `of` separately, so `reopen-share` is {t:reopen, episodeStart} over {episodeStart}, which is reopens / all starts, and `give-up-share` still counts `cap-giveup` rows, which carry no episodeStart. No flag, default or `advance` changes, so nothing moves toward default-on. The new tests fail on the old code: shift, hold, raw-hold and reopen by behaviour, and the after-window and different-key cases only through the missing `episodeStart` field. The Change class line has an accepted `CMT-` form and adds no switch.

Points the artifact should state, most important first:
(1) The raw-row hold is not gated on `calmEnabled`. The sentinel always passes `lastRawRows`, so the legacy, calm-dark path changes too, and the `EpisodeReconcileInput.rawRows` doc comment ("consumed only under cfg.calmEnabled") is now stale. The rollback line is also incomplete: setting `resolveHoldMs: 0` leaves the raw hold in place as well as the shift and the key-level reopen.
(2) Version, manifest and protocol rows each have a single key (for example `instarVersion`). So a new release rollout that starts within 60 minutes of the last one converging becomes a reopen of the old item, with "this divergence is back" and a reopen-latch increment. The reopen-share bar can therefore rise with release cadence rather than guard flapping. Worth a line in §2 or §5.
(3) Episodes now last through a rolling version split, so the 24h "still divergent after 24h" escalation can fire where the old split episodes never reached it. The raw-hold branch returns before `maybeEscalate` and the derived escalations, so an episode held open only by unconfirmed raw divergence never escalates.
(4) M6 removes flag rows from both confirmed and raw rows during a version skew. A flag episode can therefore still close "restored" falsely if suppression lasts longer than 15 minutes (it used to be 90 s). This is better than before but not "agreement held".
(5) After a shift, an `executing-verifying` fix is cleared through the silent `fix-cleared-row-gone` path while the key is still divergent. This is the same shape as before, but now it is the normal path.
(6) Lowering the floors (minSamples 50 to 10, opens 100 to 10) weakens the evidence bar. That is justified by the real episode rate, and `advance` stays `code`. The counts quoted also differ: the ladder plan and test comment say 367 of 385, while §Summary says 387 / 370 / 367 of 367.


**Author response (2026-12-04):** findings 1–3 and 5 are fixed or written in. The `rawRows` comment is corrected, the rollback line is made complete, the raw-hold path now runs the escalation check, and fix verification is judged by disagreement; each has a test. Findings 2 and 4 are stated as known limits under §2. Finding 6: the counts are made consistent (370 of 387 within 2 min; 367 of 367 checkable on the same key), and the weaker evidence bar is named in the Summary.


**Fresh reviewer on the exact staged tree 3556f27f (2026-12-04 14:27): CONCERN, now fixed.** The blocker was a `tracking.plan` of 497 characters, over the registry reader's 400 limit, which would have made the reader refuse the whole ladder file. The plan is shortened to 341 characters, and the ladder test now parses through `parseLadderRegistry`. Minor notes taken: give-up rows are now marked so old rows cannot inflate give-up-share, the raw-hold skips are disclosed in §2, and the file count is corrected. A fresh reviewer reads the corrected tree before the commit.

---

## Evidence pointers

- Grading script output (this session, 2026-12-04): 387 opens; 370 within 2 min of a close; 355 share a key with the closed episode; 367 of 367 had changed rows (0 identical) — the false-restored pattern.
- Tests: `tests/unit/machine-coherence-episode-manager.test.ts` (new block "sustained agreement + same-disagreement reopen (CMT-2635)" + ladder bar test), existing close/reopen tests pinned to `resolveHoldMs: 0`; `tests/unit/machine-coherence-calm-narration.test.ts`.

---

## Class-Closure Declaration (display-only mirror)

- **`defectClass`** — `unbounded-self-action`
- **`closure`** — `guard`
- **`guardEvidence`** — `{enforcementType: ratchet, citation: tests/unit/machine-coherence-episode-manager.test.ts#sustained agreement + same-disagreement reopen (CMT-2635), howCaught: the controller's close→open edge now requires the disagreement (dimension|key) to be absent from confirmed AND raw rows for resolveTicks and resolveHoldMs; a version move mid-disagreement is a silent row-shift, so the steady state under a persisting split is one open episode (bound: one start per real heal-and-return, reopen within 60 min counted as reopen and latched after 3), and the per-day item cap plus reopenLatch remain the settling brake. The shift test fails on the old code (close + new open).}`
