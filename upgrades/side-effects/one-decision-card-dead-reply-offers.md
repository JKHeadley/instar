# Side-Effects Review — two messages stop offering replies nothing handles

**Version / slug:** `one-decision-card-dead-reply-offers`
**Date:** `2026-12-02`
**Author:** `echo (One Decision Card project session)`
**Second-pass reviewer:** `not required`
**Change class:**
`Change class: correction — corrects: audit ledger-v2 rows D-067 and D-074 (a "yes restart" reply and a "re-engage" phrase that no code handles; traced at main 71a3820434) — surface: Slack restart reply, Threadline loop-pause notice`

## Summary of the change

Tier 1 of the One Decision Card project repairs asks that a person can never answer. Two are pure wording: the fix removes the dead offer and, where something real exists, points at it.

- `src/monitoring/PresenceProxy.ts` `handleRestart`: the Slack standby "restart" command replied `Reply "yes restart" to confirm`. Nothing reads "yes restart" (`handleCommand` accepts only quiet, silence, resume, unstick, restart; grep finds no other handler). It now says the restart cannot be done from this command and points at "unstick", which the same handler does accept.
- `src/commands/server.ts` loop-budget hub notice: it ended with `Say "re-engage" in this topic`. No code handles "re-engage" (grep across src). The sentence is removed; the notice still says the loop was paused and with whom.
The third wording fix from the same audit pass (the external-hog arm instruction, D-099) touches PostUpdateMigrator and ships separately at Tier 2, per the Chief of Staff's floor ruling of 2 December.

Tests: `tests/unit/one-decision-card-dead-reply-offers.test.ts`.

## Decision-point inventory

No decision point is added, modified or removed. No gate, filter or authority changes; only message text.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

---

## 2. Under-block

No block/allow surface — under-block not applicable. The real remaining gaps are named, not hidden: Slack still has no way to restart a session from the standby command (D-067 needs a real restart action, which is shared-card work), and the loop-pause notice still has no re-engage control (D-074). Each stays open in the project's Tier 2 list.

---

## 3. Level-of-abstraction fit

Right layer: the defect is the wording at the point the message is built, so the fix is there. A standing check that no outgoing message offers a reply with no handler belongs to the project's Tier 4 converge step, not to this change.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change has no block/allow surface.

Only text changes; nothing blocks, allows or decides.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point.

---

## 5. Interactions

- **Shadowing:** none. `handleRestart` still returns true so the Slack adapter treats the command as handled, exactly as before.
- **Double-fire:** none; each message is still sent once from the same place.
- **Races:** none; no shared state touched.
- **Feedback loops:** none.

---

## 6. External surfaces

- Users see different wording in Slack (restart reply) and in the Threadline hub (loop-pause notice). Both now only offer things that work.
- Operator surface: no operator-facing action is added. The change removes two dead ones from view.

---

## 6b. Operator-surface quality

No operator surface file touched (no dashboard, approval page or form) — not applicable.

---

## 6c. Delight the user

No screen file touched — not applicable.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local BY DESIGN for the two messages: each is sent by the machine that runs that session or relay thread, under the same one-voice path it used before (no new sender). No durable state, no URLs, no status surfaces changed.

---

## 8. Rollback cost

Pure wording change. Revert and ship a patch.

---

## Conclusion

Clear to ship. Two dead offers removed, both sides tested (the dead reply is gone; the remaining pointer leads to a handled command). The deeper repairs for these rows stay on the project's list.

---

## Evidence pointers

- Audit rows: `.instar/state/handoffs/card-standard-audit/ledger-v2.md` (D-067, D-074) and `tier1-worklist-20261202.md`.
- Handler trace (main 71a3820434): `PresenceProxy.handleCommand` lines 906-928; grep for "yes restart" and "re-engage" across `src/` finds only the offers.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect in the class registry's sense (no LLM prompt, hook, gate, parser or classifier is fixed; two notification strings) — not applicable. The class "a message offers a reply or screen that nothing handles" is tracked for a standing check in the One Decision Card project's Tier 4.

- **`defectClass`:** `unbounded-self-action` — **`closure`:** `n/a` (negative declaration). Reason: text-only change; no self-triggered action is added or modified. The Slack restart reply answers a user-typed command once, the loop-pause notice keeps its existing one-shot budget-exhaustion trigger.
