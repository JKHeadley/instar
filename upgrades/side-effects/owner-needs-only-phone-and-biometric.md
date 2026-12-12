# Side-Effects Review — a proposed article: the owner needs only a phone and a face or fingerprint

**Version / slug:** `owner-needs-only-phone-and-biometric`
**Date:** `2026-12-12`
**Author:** `echo`
**Second-pass reviewer:** `two readers who wrote none of it (rounds 1 and 2), see below`
**Change class:** `Change class: no-behaviour-change — one proposed article in the standards registry, its name-back line and generated tree lines, the review record bound to the text, and one test's article count; no code path, switch or setting changes`

Tier 1. Registry text, one generated block, review records and one test's expected count. No test, build or suite was run by the author.

## Summary of the change

On 24 November 2026 the owner tested linking his phone, was told the result was a pass and sent to a computer to finish, and answered that the phone and a face or fingerprint check must be all he needs. That rule has been kept as a memory note since and was never written into the registry. This adds it as a proposed article, *The Owner Needs Only a Phone and a Face or Fingerprint*, a child of *Mobile-Complete Operator Actions* in the Interaction family. It is marked proposed and pending operator ratification; the owner's approving review on the pull request is what ratifies it. The article says plainly that the check that would enforce it is not built and names what is owed: the approval slip of rule (5), which two open items would build, and the completion gate's requirement of an owner-finished row, tracked as commitment CMT-4100.

## Decision-point inventory

- `docs/STANDARDS-REGISTRY.md` — add one article; add one name-back line under its parent; one line in the pending list; the generated hierarchy block gains one relation.
- `docs/specs/reports/…` and `docs/audits/…` — add — the Interaction family review and its evidence record.
- `docs/standards-registry-area-audits.json` — modify — the Interaction entry points at the new record.
- `tests/unit/standards-coverage-ratchet.test.ts` — modify — the expected article count rises by one and the new title is asserted present.

No runtime decision point is added or changed. No file under `src/` is touched.

## 1. Over-block

No block/allow surface is added. The article's test rule ("a flow that sends the owner off the phone is not a pass") is a reporting rule for agents, held by no check today.

## 2. Under-block

The article states its own gap: the completion gate does not yet require the owner-finished row in the live-test record (tracked as commitment CMT-4100), and the signed approval slip of rule (5) is not built. It is recorded as documented-only with that said, not as enforced.

## 3. Level-of-abstraction fit

The parent says an operator action can be finished from a phone. The child narrows it for the owner: the phone and one face or fingerprint check are the whole requirement. It restates nothing the parent already holds.

## 4. Signal vs authority compliance

No block/allow surface. Nothing in this change holds blocking authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic is added. The one question the article asks ("did the owner finish with only the phone and a face or fingerprint check?") is answered from the run's record by a reader who did not run the flow.

## 5. Interactions

- The direction guard in `standards-coverage --check` refuses a new article until the owner's approving review. Expected.
- This change must land after the change that adds two Substrate articles: both move the article count and the generated relation count. The count and the generated block here are made on top of that one.
- A push after the owner approves dismisses the approval, so the reviewed commit must be the final one.

## 6. External surfaces

None at run time. The registry ships in the package as a copied asset. `docs/STANDARDS-REGISTRY.md` is protected in `.github/CODEOWNERS`.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface is touched — not applicable. The article is about operator surfaces; it changes none.

## 6c. Delight the user (Delight the User standard)

Not applicable: no screen is touched.

- Screenshots: no visible change — registry text, review records and one test count.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable: text shipped with the release, the same on every machine.

## 8. Rollback cost

Revert the commit. No stored state, no migration. A revert is itself a registry edit and needs the owner's approving review.

## Conclusion

Safe to land as a proposed article once the owner approves the pull request. Stated, not hidden: the check that would enforce the article is tracked (commitment CMT-4100) and not built, so today a reader who did not run the flow is what holds it; the owner has not ruled on whether a typed PIN counts as needing something besides the phone and the face or fingerprint; the words beyond his two quoted passages are the agent's.

## Second-pass review (if required)

**Reviewer:** three independent readers who wrote none of this change. Concur.

- Rounds 1 and 2 read the article on its first base. Round 1 raised nine points and round 2 three (one required); all are in the text.
- A third reader read this tree as a difference against the change it sits on: the registry lines are byte-identical to the text the first two rounds settled, the three round-2 points are present, the review record's hashes agree, the registry checks pass, and no line claims the owner approved the wording. It required one correction to this file (what the open question about a typed PIN actually asks) and advised four looser wordings here, in the release note and in the plain note. All five are applied.
- After the built-in constitution check the article's Rule (4), Fails, In practice, Earned from and Applied through were changed (report findings 10 to 13), and a fourth reader who wrote none of it read that difference.
- Left as advised, because the family review report is bound by hash: its findings list groups the readers' points into seven rather than naming each of the twelve.

## Evidence pointers

Registry check results are in the release note and the family review report.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This change adds a proposed standard and fixes no shipped code defect.
