# Side-Effects Review — Frontier Models Design and Review; Efficient Models Build (1.x counterpart of the proposed 2.0 Rule 124)

**Version / slug:** `constitution-frontier-design-review`
**Date:** `2026-12-25`
**Author:** `echo`
**Change class:** no-behaviour-change — one approved article in the standards registry, its name-back line and generated tree lines, the alignment map, the family audits, one test count and one comment; no code path, switch or setting changes
**Second-pass reviewer:** `codex-cli on gpt-6.2-sol, on both books' diffs, the approved article and the source messages`

## Summary of the change

A constitution text change, Tier 1 as a change: a text and one comment, undone by a revert. The specification it comes from, `docs/specs/frontier-design-review-standard.md`, is Tier 2. No runtime code. One comment in `src/core/designLane.ts` names the article back, because the registry's own check asks this of every program file an article cites. Four of the article's six lines are the exact text of the spec's "Constitution wording" section, which the operator approved; the source messages were read and match the quoted words. It sits in the Building family right after *Keep the Doorway/Model Map Current* and is a tree node under *Structure beats Willpower*, which names it back in one sentence. The **In practice** line describes the finished state; the **Applied through** line says which part runs today. Its added **Tree placement.** line, marked as the agent's, carries the placement. Checklist from the spec: hierarchy regenerated (56 relations across 30 parents), coverage count 112 to 113 on current main `tests/unit/standards-coverage-ratchet.test.ts`, Building and The Root family audits re-recorded with one report, an alignment-map pair row and change row, and the separate 2.0 counterpart remains outside this checkout and is not claimed as a local test. The underlying frontier-design-review specification is already on current main, so this change adds only its 1.x registry article and the alignment paperwork. Effort: three review rounds on the paired change (two in the 2.0 book, one in the alignment map and placement paragraph), proportionate for a two-book constitution change.

## Decision-point inventory

None added. No code path changes.

---

## 1. Over-block

No block surface is added by this change. The article names the outbound gate and Work Board hold; those are built by the spec's stages, not here.

## 2. Under-block

The routing lane is present on current main. The approval hold is described in the frontier-design-review specification, while the hold itself remains a future stage. The Applied-through line names `src/core/designLane.ts` and that specification, both present on current main, so the standards-coverage check has no dangling reference. This record does not claim that the future hold is already live.

## 3. Level-of-abstraction fit

A child of *Structure beats Willpower*, as the approved spec places it: it turns one stated rule that lived in a memory note into routing and a hold. It sits in Building beside the model-map article it builds on, because the standards ratchet keeps The Root as its single founding article; a cross-family parent has precedent (*A Decision That Can Block Must Live Where the Checks Can See It*).

## 4. Signal vs authority compliance

Compliant: the article creates no authority here. In the spec, review records are signals and the outbound judge holds the blocking authority within stated floors (`docs/signal-vs-authority.md`). The operator keeps the one approval.

## 5. Interactions

The independent Building and Root family read found no contradiction or duplicated obligation with *Keep the Doorway/Model Map Current*, *Iterative Audit to Convergence*, *Judgment Within Floors*, *No Silent Degradation to Brittle Fallback*, *Framework-Agnostic* or *No Feature May Require a Purchased Service*, and no change of meaning in the root. The standards direction guard requires the operator's approving GitHub review on the final commit for the addition and the root's back-reference; that is expected for every constitution change.

## 6. External surfaces

None at runtime. The published constitution text changes; the shipped registry asset copies it at build time.

## 7. Multi-machine posture

Repo-tracked text; unified.

## 8. Rollback cost

A revert of the article, the root's back-reference, the regenerated hierarchy, the map rows, the count assertion and the two re-recorded family audits. The registry article and its paperwork can be reverted together without changing runtime code.

## Second-pass review

**Reviewer:** independent cross-family reader, codex-cli on gpt-6.2-sol

Round 1 (1.x registry, the available specification, source messages): VERDICT NO, 4 must-fix. Three concerned the separate 2.0 book and one concerned the 1.x placement paragraph. Round 1 treated the approved article text as unchanged; this final record names the one Applied-through wording difference explicitly. One concerned the alignment map's result arithmetic: its categories already summed one short of the article count before this change (55 + 41 + 3 = 99 against 100); this change adds one 1.x article and records its proposed 2.0 counterpart; it does not add a 2.0 rule. Round 2: VERDICT NO, 2 must-fix, both here: the map's change row described removed 2.0 wording, and the placement paragraph overstated what the approval established; both fixed. Round 3 narrow recheck: VERDICT YES. Family reads: The Root with the article first placed there, then Building and The Root after the move: VERDICT YES. Report: `docs/specs/reports/frontier-design-review-family-audit-2026-12-25.md`. Concur with the review.

The source messages were read and match the quoted words.

## Counterpart

Counterpart: Rule 124 is still open in the separate instar-2 repository. The current 2.0 main book ends at Rule 123, so this checkout adds no 2.0 file and the alignment row remains proposed.

## Test expectations changed

`tests/unit/standards-coverage-ratchet.test.ts`: article count 112 to 113 on current main.

## Constitution check

One completed constitution check ran on 25 December 2026 at 13:01 Pacific over 112 standards, with no open finding. Afterwards the wording of the papers and of the line "Applied through" was corrected so that it says what runs today; two internal conversation numbers were taken out of "Earned from", and the check was not run again.
Constitution counterpart: none: Rule 124 of the 2.0 book is only proposed there and not yet on its main branch.
