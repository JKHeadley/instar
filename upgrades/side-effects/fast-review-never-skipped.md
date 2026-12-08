# Side-Effects Review — Fast review, never skipped review

**Version / slug:** `fast-review-never-skipped`
**Date:** `2026-12-08`
**Author:** `echo`
**Second-pass reviewer:** `not required (Tier 1 guidance text; no decision-point code)`
**Change class:** `Change class: capability — ladder: not applicable: guidance text only, no runtime flag or switch`

## Summary of the change

Adds one awareness registry entry, `src/data/awareness/fast-review-never-skipped.md` ("Fast review, never skipped"), and finishes its spec `docs/specs/fast-review-never-skipped.md`, converged with its report and tag in this change. The entry tells every agent to start a design's review at once, use the fastest review the current rules allow without skipping any required check or reviewer, open every shared design with exactly one status ("unreviewed draft", "draft under review", or "converged"; less-reviewed when unsure), and never ask for approval on an early draft. The registry writes it into `## Feature notes` for fresh installs, upgrades and the Codex/Gemini instruction copies. No code, route, state or switch changes.

## Decision-point inventory

No decision-point surface in code. The guidance informs two agent judgments (which review route, which status label); both stay under the existing spec-converge rules (route) and the sharing agent's observed status with a less-reviewed fallback (label), unchanged; the live B25 check still requires the constitution-check result on approval requests.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

---

## 2. Under-block

No block/allow surface — under-block not applicable. The guidance cannot force a label; an agent may still mislabel a draft. The live B25 check only requires that an approval request reports the constitution-check result; it does not verify required reviewers ran. Against skipped review this guidance is the only added protection; the frontier standard's reviewed-design check (specified, not yet live) is the planned enforcement.

---

## 3. Level-of-abstraction fit

Right layer: agent-facing awareness text delivered by the one registry built for it. Eligibility and convergence evidence stay in the spec-converge skill; enforcement on approval requests stays with the live B25 check and the frontier standard's planned reviewed-design check. The entry feeds judgment and duplicates neither.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [ ] No — this change produces a signal consumed by an existing smart gate.
- [x] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context (LLM-backed with recent history or equivalent).
- [ ] ⚠️ Yes, with brittle logic — STOP.

Guidance text only; it holds no authority.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The two touched judgments are classified judgment-candidate in the spec, with their existing floors and arbiters.

---

## 5. Interactions

- **Shadowing:** none; the entry adds text, not a check.
- **Double-fire:** none; no second gate was added beside the live B25 approval-request check.
- **Races:** none; no shared state.
- **Feedback loops:** none.
- **Size:** the title joins the size-limited capability list at the top of the instruction document; it is 26 characters against `CLAUDE_MD_CORE_BUDGET_CHARS` (84,000). The size test and `tests/unit/claude-md-core-headroom.test.ts` (2,000 characters of required free space) report any overrun in the booked verify.

---

## 6. External surfaces

- Other agents: every agent's instruction document gains one `## Feature notes` entry on its next update.
- External systems, persistent state, timing: none.
- Operator surface: no operator-facing actions.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

---

## 6c. Delight the user (Delight the User standard)

No screen a person sees is touched — not applicable.

- Screenshots: no visible change — the change adds instruction text for agents only.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Replicated by release: stateless shipped content rendered from each machine's installed release, identical on machines at the same release wherever the registry block renders; a mixed-version window briefly differs, and a persistent local render error keeps a machine stale until repaired (the registry reports it). No notices, no durable state, no URLs. Status surfaces: none added or changed.

---

## 8. Rollback cost

Delete the entry file and ship a patch; the next update removes the text from every agent. No persistent state, no user-visible regression.

---

## Conclusion

A guidance-only Tier 1 change through existing delivery. The review kept it free of new enforcement (approval requests stay with the live B25 check and the frontier standard's planned reviewed-design check) and kept the title short for the size budget. Clear to ship once the awareness registry test and size test pass in a booked verify.

---

## Second-pass review (if required)

Not required (Tier 1 guidance text). The spec's convergence review covers the change class and posture.

---

## Evidence pointers

- Spec: `docs/specs/fast-review-never-skipped.md`
- Convergence report: `docs/specs/reports/fast-review-never-skipped-convergence.md`

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This adds guidance; it fixes no defect in an existing prompt, hook, config, skill or standards text.
