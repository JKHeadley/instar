# Side-Effects Review — offline report of merged worktree release eligibility

**Version / slug:** `merged-worktree-release-report`
**Date:** `2026-12-06`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (see Second-pass review)`
**Change class:** `Change class: capability — ladder: not applicable: manually run offline report with no runtime, scheduler or write path. Remove the script to roll back.`

## Summary of the change

Adds `scripts/report-merged-worktrees.mjs`, the first build of the approved spec `docs/specs/merged-worktree-release.md` (converged in 7 rounds, approved by the Chief of Staff for an offline report only). The script reads one JSON snapshot file named on the command line, takes an optional evaluation time for replay (a full UTC ISO timestamp; anything else is refused with exit code 1 and no report), and prints JSON with one verdict per checkout: `would-release` only when every piece of evidence is present and fresh, otherwise `hold` with every reason. It does not fetch, schedule, write, archive, touch Git, or remove anything. The file ships in the npm package (the `scripts` folder is published), but no server code, hook, job, migration, or agent-installed file calls it; it runs only when a person invokes it. The pull request also carries the spec, its plain-language companion, the convergence report and the follow-up spec that gates any future removal.

Tier 2, covering the whole pull request. Size: 1 code file (the report script, 57 lines), 1 test file, 5 fixtures, spec and plain-language companion. Effort: the spec converged in 7 rounds on 2026-11-25, and an eighth round on 2026-12-06 added its related-work section, the replay-time rule and a not-applicable ladder line; the repair commit (0b64f0c4) added the decision record and release note at Tier 1; this follow-up, at Stewardship's request (3e137486), adds strict ISO_TIME validation, fixture replay tests, and the spec's related-work section, which re-opened the spec's approval; the Chief of Staff re-approved it at digest 3b7083d0. The script was first committed without the commit hooks, which is why the repair commit exists.

## Related work

The approved spec `docs/specs/merged-worktree-release.md` drives this build; its own `## Related work` section records the full search and a decision for each match. `docs/specs/merged-worktree-removal-followup.md` gates any later archive or removal behind its own converged design. The existing worktree reaper keeps sole custody of removal; this report neither reads nor changes it. Open PR #3452 adds a second reclaim measurement and merged-into-main rule, and open PR #3493 changes the reaper's rules for rebuildable installs; neither conflicts with an offline report, and the removal follow-up now names reconciling all three rule sets as a precondition. PR #3837 shares dependency sets at checkout creation and is unrelated to eligibility. The stewardship evidence collector that will produce the input snapshot is separate work owned by machine stewardship.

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

A report-only script with no caller and no write path. The review found no side effect. The two gaps the first review recorded are closed in the follow-up: `tests/unit/scripts/report-merged-worktrees.test.ts` replays the five fixtures in `tests/fixtures/merged-worktrees/` (eligible, recent, stale, mismatched, missing) through the real CLI, proves the input stays byte-identical and the working directory unchanged, pins the script's only import to `readFileSync`, and checks nine non-ISO times are refused (including one- and two-digit fractions). Clear to ship as an internal change with an internal-only release note.

---

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent (Claude, fresh context, read-only), Tier 2 pass, 2026-12-06
**Independent read of the artifact: concur** (after the findings below were resolved)

Tier 2 pass over the whole pull request, including the follow-up:
- Related work missed open PR #3493 and merged PR #4075, and set PR #3452 aside too lightly. Fixed: both added, the search widened to reaper and reclaim, the merged-PR source marked partial, and the removal follow-up spec now requires reconciling #3452 and #3493 with this report before any removal.
- The spec's approval wording was inconsistent with its front matter. Resolved by re-running the convergence tag, which clears the old approval; the Chief of Staff re-approved at digest 3b7083d0 (3910cf65) after Stewardship read back the spec bytes (bf5229cc), and ruled no fresh cross-model review was needed for round 8.
- Stale artifact and release-note text. Fixed here and in the release note.
- The time check accepted one or two fraction digits. Tightened to exactly three, with two new refusal cases.
- Confirmed by hand that all five fixtures give the expected verdicts; the tests cover the spec's Verification section; the plain-language companion is accurate and does not change the approved design; the change class is still right.

Change-class punctuation repair (Stewardship a114bcdc, 2026-12-06): the merge runner's parser split the old ladder reason at its semicolon into a second, invalid route. The reason now ends in a full stop. A fresh independent reviewer (Claude, read-only) concurred: with both this branch's and current main's scripts/lib/change-class.mjs, the new line parses as exactly one not-applicable route and the old line is refused. Nothing else changed.

Earlier Tier 1 pass (repair commit 0b64f0c4), same kind of reviewer: concurred after the change class was corrected to capability and the artifact stated that the file ships in the package; it raised the missing fixture tests and the loose time argument, both closed above.

---

## Evidence pointers

Orphan-deferral override (INSTAR_DEV_ALLOW_ORPHAN_DEFERRALS=1, logged in `.instar/instar-dev-traces/orphan-deferral-overrides.jsonl`): the pre-commit gate flags three uses of the word "follow-up" inside the spec's Related work block. Each one names the existing removal spec `docs/specs/merged-worktree-removal-followup.md`, owned by Machine Stewardship, so none is an untracked deferral. Rewording them would change the related-work digest (3b7083d0) that the Chief of Staff approved, and that approval does not carry to a new digest.

Fixture replay: `tests/unit/scripts/report-merged-worktrees.test.ts` with `tests/fixtures/merged-worktrees/*.json`, evaluated at 2026-12-06T08:00:00Z.

Spec: `docs/specs/merged-worktree-release.md`; convergence: `docs/specs/reports/merged-worktree-release-convergence.md`; removal gate: `docs/specs/merged-worktree-removal-followup.md`.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. No self-triggered controller is added.
