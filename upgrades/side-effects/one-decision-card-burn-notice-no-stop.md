# Side-Effects Review — the spending-slowdown notice stops offering a STOP reply

**Version / slug:** `one-decision-card-burn-notice-no-stop`
**Date:** `2026-12-02`
**Author:** `echo (One Decision Card project session)`
**Second-pass reviewer:** `not required`
**Change class:**
`Change class: correction — corrects: audit ledger-v2 row D-027 (the throttle notice says "reply STOP to release it sooner"; no code releases a throttle early, and MessageSentinel treats a bare "stop" as an emergency stop; traced at main 71a3820434) — surface: the Telegram notice sent when Instar slows a component down for spending too much`

## Summary of the change

`src/monitoring/BurnThrottleRunbook.ts`: when the burn runbook installs a throttle, its Telegram notice ended "or you can reply STOP to release it sooner". The trace at main: `BurnAlertButtons` (the planned Release/Snooze/Extend buttons) is imported by nothing; `LlmRateGate` has no early-release method; and `MessageSentinel` lists "stop" among its emergency-stop tokens, so following the instruction would stop the conversation's session and leave the throttle in place. The sentence is removed. The notice keeps the automatic-resume time, which is true: the throttle expires on its own. Test: one new case in `tests/unit/burn-detection-phase-4.test.ts` (no STOP offer; the stated resume really happens).

## Decision-point inventory

No decision point added, modified or removed. Notice wording only.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

## 2. Under-block

No block/allow surface — under-block not applicable. The real gap stays named: the owner still has no early-release control for a throttle. That belongs on the shared decision card (One Decision Card Tier 2), together with deciding whether the unused `BurnAlertButtons` module is wired or removed.

## 3. Level-of-abstraction fit

The defect is the sentence at the point the notice is built, so the fix is there.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change has no block/allow surface.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point.

## 5. Interactions

- **Shadowing / double-fire / races:** none; the notice is still sent once from the same place.
- **MessageSentinel:** this removes a prompt that steered the owner into an emergency stop. Sentinel behaviour itself is unchanged.
- **Feedback loops:** none.

## 6. External surfaces

The Telegram notice text changes. No operator-facing action is added; a misleading one is removed.

## 6b. Operator-surface quality

No operator surface file touched — not applicable.

## 6c. Delight the user

No screen file touched — not applicable.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local BY DESIGN: the runbook runs on the machine whose component is throttled and sends through the existing burn-alert delivery path, unchanged. No durable state, URLs or status surfaces changed.

## 8. Rollback cost

Pure wording change. Revert and ship a patch.

---

## Conclusion

Clear to ship. One misleading instruction removed, tested on both sides.

---

## Evidence pointers

- `.instar/state/handoffs/card-standard-audit/ledger-v2.md` row D-027; `tier1-worklist-20261202.md`.
- Trace: `grep -rn BurnAlertButtons src` finds only its own file; `src/core/MessageSentinel.ts:180` lists 'stop'.

---

## Class-Closure Declaration (display-only mirror)

- **`defectClass`:** `unbounded-self-action` — **`closure`:** `n/a` (negative declaration). Reason: text-only change; the runbook's existing one-shot notice on throttle install is unchanged in when it fires; only its last sentence is removed.
