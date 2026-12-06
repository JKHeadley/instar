# Side-Effects Review — offline report of merged worktree release eligibility

**Version / slug:** `merged-worktree-release-report`
**Date:** `2026-12-06`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (see Second-pass review)`
**Change class:** `Change class: capability — ladder: not applicable: manually run offline report with no runtime, scheduler or write path; remove the script to roll back`

## Summary of the change

Adds `scripts/report-merged-worktrees.mjs`, the first build of the approved spec `docs/specs/merged-worktree-release.md` (converged in 7 rounds, approved by the Chief of Staff for an offline report only). The script reads one JSON snapshot file named on the command line, takes an optional ISO evaluation time for replay, and prints JSON with one verdict per checkout: `would-release` only when every piece of evidence is present and fresh, otherwise `hold` with every reason. It does not fetch, schedule, write, archive, touch Git, or remove anything. The file ships in the npm package (the `scripts` folder is published), but no server code, hook, job, migration, or agent-installed file calls it; it runs only when a person invokes it. The pull request also carries the spec, its plain-language companion, the convergence report and the follow-up spec that gates any future removal.

Tier 1 (small and fully undone by a revert; the gate's risk floor is 1): 1 code file, 43 lines. Effort: the spec converged in 7 rounds on 2026-11-25; this review took one second pass with one revision. The script was first committed without the commit hooks, so its decision record and release note were added afterwards by a repair commit. The spec was approved before the related-work stamp became a commit requirement, so the change is declared at Tier 1 rather than re-converging an approved spec.

## Related work

The approved spec `docs/specs/merged-worktree-release.md` drives this build, and `docs/specs/merged-worktree-removal-followup.md` gates any later archive or removal behind its own converged design. The existing hourly worktree reaper keeps sole custody of removal today; this report neither reads nor changes it. The stewardship evidence collector that will produce the input snapshot is separate work owned by machine stewardship.

## Decision-point inventory

- `report-merged-worktrees.mjs` verdict (`would-release` | `hold`) — add — a printed report only; no consumer acts on it. Any missing, malformed, stale or uncertain evidence holds the checkout.

---

## 1. Over-block

No block/allow surface — over-block not applicable. A wrongly held checkout only appears as `hold` in a report a person reads.

---

## 2. Under-block

No block/allow surface — under-block not applicable. A wrongly printed `would-release` causes no action: nothing removes checkouts, and the follow-up spec requires a separate converged design and opt-in before any removal.

---

## 3. Level-of-abstraction fit

Right layer for a first slice: a pure, stateless evaluator over a snapshot, so the rules can be replayed and checked before any collector or remover exists. Evidence collection belongs to the stewardship collector, and removal to the gated follow-up.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [ ] No — this change produces a signal consumed by an existing smart gate.
- [x] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context (LLM-backed with recent history or equivalent).
- [ ] ⚠️ Yes, with brittle logic — STOP.

The verdicts are a report. They hold no authority and nothing consumes them.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The rules are fixed safety floors from the approved spec (24 hours after merge, 24 verified idle hours, seven named guards, fresh evidence), and every uncertainty resolves to hold. Nothing acts on the result.

---

## 5. Interactions

- **Shadowing:** none. The legacy worktree reaper is not touched and does not read this output.
- **Double-fire:** none. The script acts only when a person runs it, and it only prints.
- **Races:** none. It reads one file once and keeps no state.
- **Feedback loops:** none.

---

## 6. External surfaces

The script ships in every install as a file, but it runs only when a person invokes it, and then it does no network, Git or filesystem writes. No operator-facing actions.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

---

## 6c. Delight the user (Delight the User standard)

No screen a person sees — not applicable.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**Machine-local BY DESIGN:** each snapshot describes one host's checkouts (the `host` field is required), and checkouts are per-machine. It emits no notices, holds no durable state, and generates no URLs. No status surface is added or changed.

---

## 8. Rollback cost

Delete the script. No persistent state, no migration, nothing on any agent to repair, nothing a user sees.

---

## Conclusion

A report-only script with no caller and no write path. The review found no side effect. Two known gaps stay open for the spec owner (machine stewardship): the spec's fixture-replay tests (positive and negative snapshots, input file unchanged) are not in this pull request, and the optional time argument uses `Date.parse`, which accepts formats looser than ISO. Neither can cause an action, because nothing consumes the report. Clear to ship as an internal change with an internal-only release note.

---

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent (Claude, fresh context, read-only), 2026-12-06
**Independent read of the artifact: concur** (after a first read raised concerns, resolved below)

- The change class was wrong: the script ships in the package and adds a new command, so it is a capability with the ladder not applicable. Fixed in the header.
- The artifact hid that the file ships in every install. Fixed in the Summary and section 6.
- No fixture tests, and a loose time argument. Recorded under Conclusion as open gaps; deferred by the author to the spec owner. The reviewer accepts this because nothing consumes the report.
- Confirmed by grep that nothing in src/, jobs, hooks or templates calls the script, and that it only reads its input file. Checked the script against the spec's hold rules: every missing, mismatched or stale piece of evidence, and every unconfirmed guard, produces a hold.
- The internal-only release note is appropriate.

---

## Evidence pointers

Spec: `docs/specs/merged-worktree-release.md`; convergence: `docs/specs/reports/merged-worktree-release-convergence.md`; removal gate: `docs/specs/merged-worktree-removal-followup.md`.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. No self-triggered controller is added.
