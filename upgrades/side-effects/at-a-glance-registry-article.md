# Side-Effects Review — At a Glance becomes a standards-registry article

**Version / slug:** `at-a-glance-registry-article`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `a non-author helper of the authoring session (read-only pass on the full uncommitted tree)`
**Change class:** `Change class: no-behaviour-change — one new standards-registry article, its review record and one source comment; no code path, switch or setting changes`

Tier 1. Registry and paperwork text, plus one comment in a source file. No test, build or suite was run by the author.

## Summary of the change

`docs/STANDARDS-REGISTRY.md` gains one article in the Interaction family, "At a Glance — Visuals Lead, Detail Waits for a Tap", which makes the rule shipped as Design Standard `DS-DATA-12` a formal standard. The generated hierarchy line is refreshed. The Interaction family gets a new review record. The article count in the coverage ratchet test moves by one. `src/scaffold/templates.ts` gains a header comment naming the standards that govern it. A release note is included.

## Decision-point inventory

- `docs/STANDARDS-REGISTRY.md` — add — one root article with the seven rules; modify — the generated hierarchy count line (56 to 57 articles with no parent).
- `docs/specs/reports/at-a-glance-interaction-family-review-2026-12-11.md` and `docs/audits/at-a-glance-interaction-family-audit-2026-12-11.json` — add — the family review and its evidence record.
- `docs/standards-registry-area-audits.json` — modify — the Interaction entry points at the new record; its floor is unchanged at 8/13.
- `src/scaffold/templates.ts` — modify — a three-line header comment. No emitted text changes.
- `tests/unit/standards-coverage-ratchet.test.ts` — modify — expected article count 104 to 105, plus a presence check for the new title.

No runtime decision point is added or changed.

## 1. Over-block

No block/allow surface — over-block not applicable. The article is a review check. It adds no gate.

## 2. Under-block

The article has no machine check, so an agent can still send a wall of text under an "at a glance" heading. The article says so in its Fails and In practice fields: nothing verifies that the non-author read took place, and a page published outside this repository passes through no gate.

## 3. Level-of-abstraction fit

The registry is the right layer for a rule the owner asked to be a standard. The detailed, checkable form stays in the Design Standard (`DS-DATA-12`), and the article points at it instead of restating its limits. The article is a root: Operator-Surface Quality covers surfaces used to authorize, decide or act, Delight the User covers the screens Instar ships, and the dashboard floors cover dashboard tabs. None of them reaches a one-off page an agent makes for a person.

## 4. Signal vs authority compliance

No block/allow surface. Nothing in this change holds blocking authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic is added. The check is a person's judgment: a non-author reads a phone-size screenshot.

## 5. Interactions

- Dashboard floor F10 and `DS-DATA-10` allow one headline sentence, while rule (3) says no sentences on the first screen. `DS-DATA-12` as shipped keeps that one headline sentence. The article says so openly: the headline is allowed today, and whether rule (3) removes it is a question the operator has not yet ruled on.
- The direction guard in `standards-coverage --check` refuses any added article until the owner's approving review on the pull request. That is expected and is not a defect of this change.
- The back-reference check reads the first 4,000 characters of every source file the registry cites. The registry now cites `src/scaffold/templates.ts`, so that file gains a comment naming the standards that govern it.
- The registry change needs a "Constitution counterpart:" line in the pull request description (One Constitution, Two Books Aligned). Whether the second book needs a matching change is not settled by this change.

## 6. External surfaces

None at run time. The registry ships in the package as a copied asset, so agents that read it see one more article. No message, route or stored state changes. `docs/STANDARDS-REGISTRY.md` is on the protected list in `.github/CODEOWNERS`, so this change needs the code owner's approving review before it can merge.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable. No dashboard file, approval page or form is touched.

## 6c. Delight the user (Delight the User standard)

Not applicable: no screen is touched.

- Screenshots: no visible change — the change adds registry text, review records and a source comment, and nothing a person sees moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable in substance: text shipped with the release, the same on every machine. It emits no notices, holds no durable state and generates no links. No status, health, capabilities or channels answer changes.

## 8. Rollback cost

Revert the commit. No stored state, no migration, no user-visible regression. A revert is itself a registry removal and needs the owner's approving review.

## Conclusion

Safe to land as a registry change once the owner approves the pull request. Open points, stated not hidden: the article is partly enforced by review only; the seven rules are the agent's wording of the owner's directive; the second book's counterpart is undecided.

## Second-pass review (if required)

**Reviewer:** a non-author helper of the authoring session (not a peer session), read-only, on the full uncommitted tree at base 4dc0b2f029, 2026-12-11, in two rounds
**Independent read of the artifact: concur**

Round 1 returned a concern with six findings. One was a design finding: rule (3) allows no sentence on the first screen, while `DS-DATA-12` as shipped allows the one headline sentence `DS-DATA-10` requires. Five were precision findings about the machine-check coverage wording, two facts in Earned from, and the wording of two neighbour comparisons. All six were applied. Round 2 returned accept. The reviewer's words: "The independent reviewer concurs: the seven rules match the draft, every cited fact and path checks out, the lints are clean, and the one difference between rule (3) and DS-DATA-12 is stated openly with a workable instruction for today, pending the operator's ruling." The reviewer could not check the 2026-12-11 ratification quote, which is not in the repository, and noted that the headline question stays honest only if it is put to the owner. The change class was not challenged.

## Evidence pointers

`node scripts/check-repo-invariants.mjs` was run on the tree. The registry checks were run before and after the change; their results are in the release note.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This change adds a standard and fixes no defect.
