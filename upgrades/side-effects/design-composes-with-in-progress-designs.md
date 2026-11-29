# Side-Effects Review — a design composes with Instar's shipped and in-progress designs (P27 + one ratified constitution article)

**Version / slug:** `design-composes-with-in-progress-designs`
**Date:** `2026-11-29`
**Author:** `echo (Token Pacing session, topic 144201)`
**Second-pass reviewer:** `independent reviewer subagent (three rounds; see below)`

## Summary of the change

Tier 1 (documentation and reviewer wording; a revert fully undoes it). The operator ratified a constitution amendment on 2026-11-29 at 13:43 PST in topic 144201, answering "yes" to: "A design composes with Instar's shipped and in-progress designs. Finding the ones it touches is part of the design, and the review is given them." It was earned from the Token Pacing post-mortem of the same day, in which an unreviewed design contradicted Project Momentum's Standing Projects plan.
- **Constitution:** `docs/STANDARDS-REGISTRY.md` gains the ratified article *A Design Composes With Instar's Shipped and In-Progress Designs* in the Building family, as a tree node under *Occam's Razor — Simplest Robust Route*. Occam's Razor's tree placement names the child back, the generated hierarchy block was regenerated (48 relations across 27 parents), and the article is listed under "Proposed 2.0 amendments".
- **Principles book:** `docs/INSTAR-DESIGN-PRINCIPLES-AND-LESSONS.md` gains P27, and the reviewer index range becomes P1-P27.
- **Reviewer question:** `skills/spec-converge/templates/reviewer-lessons-aware.md` gains Q7 (seven structural questions).
- **Ratchet:** `tests/unit/standards-coverage-ratchet.test.ts` pinned article count moves 103 to 104.

Size: seven files plus this artifact, about 120 lines of prose; no source code. Effort: no spec review rounds (Tier 1, the PR is the review surface); no commit attempts yet.

## Decision-point inventory

One reviewer question is added to the lessons-aware reviewer. It is a reviewer judgment inside the existing convergence process, classified DESIGN or PRECISION by the reviewer, never a keyword gate. There is no runtime decision point.

## 1. Over-block

A spec that legitimately builds its own machinery beside an in-progress design could draw a Q7 finding. Q7 makes it a finding only when no reason is stated, so the remedy is one sentence of reasoning, not a redesign.

## 2. Under-block

A reviewer can still miss a related design: there is no automated inventory of in-progress designs yet (separate work, routed to the Project Alignment effort by the Chief of Staff), and Q7 asks the reviewer to say which sources it could not search. Nothing here stops an unreviewed design from being shown to the owner; that is a separate fix from the same post-mortem.

## 3. Level-of-abstraction fit

It sits at the spec-review layer, where designs are shaped, before anything is built, and it is wording inside the review that already runs, as the parent article (Occam's Razor) requires: no new classifier, gate or sentinel.

## 4. Signal vs authority compliance

- [x] No: this change has no block/allow surface.

The reviewer produces findings and the convergence process weighs them, as for every other question.

## 4b. Judgment-point check

No new static heuristic. Q7 is an explicit judgment question, and the article declares itself judgment-bound.

## 5. Interactions

- **Lessons-aware reviewer:** Q4 (the subsystems below the spec) reads shipped code; Q7 reads designs, shipped or not. Q6 asks whether a design's own restrictions leave a benefit; Q7 asks whether the design duplicates another.
- **Integration reviewer:** covers migration and compatibility against existing code; Q7 does not change it.
- **Template refresh:** the reviewer templates are refreshed in every agent on update (the same path that carried Q6), so Q7 reaches existing agents.
- **Standards coverage:** the Building family's area audit is now stale, because its text changed. A fresh independent family review, its audit record and its ledger entry in `docs/standards-registry-area-audits.json` are required before the ratchet test passes. The direction guard also asks for the operator's approving review because *Occam's Razor* was edited (its child acknowledgement); the registry already requires his code-owner approval.

## 6. External surfaces

None at runtime. Specs reviewed after this ships get one more reviewer question.

## 6b. Operator-surface quality

Not applicable: no operator surface (dashboard, approval page, grant or secret form) is touched.

## 6c. Delight the user

No visible change: no screen file is touched; the change is documentation and reviewer wording.

## 7. Multi-machine posture

Not applicable: shipped documentation and templates, identical on every machine through the package and the template refresh.

## 8. Rollback cost

Revert the text and regenerate the hierarchy block. No state, no migration.

## Conclusion

Documentation-level change carrying out a ratified operator decision. The Building family review and the second-pass review are recorded (see below). Clear to ship; it lands with the operator's code-owner approval on the pull request.

## Second-pass review (if required)

An independent reviewer subagent, with no authoring role, read the change statically over three rounds and ran the registry lints.
- **Round 1:** CONCERN, with three design findings: the Rule carried elaboration beyond the ratified text, Fails added an owner-presentation gate the operator had not ratified, and Q7 added an unstated finding. It also raised precision findings.
- **Round 2:** CONCERN. P27 still carried the old elaboration.
- **Round 3:** both fixed, and the reviewer had stated it would accept once they were.

The Rule is now exactly the ratified text, and the article, P27 and Q7 agree. **Concur with the review.** The family audit is recorded in `docs/audits/design-composes-with-in-progress-designs-building-2026-11-29.json`, with its report at `docs/specs/reports/design-composes-with-in-progress-designs-building-review-2026-11-29.md`.

## Evidence pointers

Read-only lints run with plain node on the edited tree, all clean: `lint-registry-insertion-placement` (104 articles), `lint-registry-tree-parentage` (48 relations, all bidirectional), `lint-single-governing-obligation`, `lint-standard-code-backreference`, `lint-documented-only-countdown`, `lint-bounded-judgment-input`, `lint-no-direct-standards-registry-path`, `generate-standards-hierarchy --check`. `standards-coverage.mjs`: total 104, false claims 0, dangling 0, unrecognized sections 0; Building area audit stale (expected, see section 5). Tests were not run.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect fixed and no self-triggered controller — not applicable.
