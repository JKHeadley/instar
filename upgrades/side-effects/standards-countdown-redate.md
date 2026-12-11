# Side-Effects Review — the 21 December standards countdowns move to two dates in 2027

**Version / slug:** `standards-countdown-redate`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `Ladder Compass's checker (non-author)`
**Change class:** `Change class: no-behaviour-change — 43 countdown dates in the standards registry and the review records bound to its text; no code path, switch or setting changes`

Tier 1. Registry dates and paperwork text. No test, build or suite was run by the author.

## Summary of the change

`docs/STANDARDS-REGISTRY.md` carried 43 countdown dates of 21 December 2026. Twenty-two move to 22 March 2027 (The Substrate, Shipping, the registry's closing sections) and twenty-one to 19 April 2027 (Building). No standard is reworded and no countdown is closed. The family review records for Building, Shipping and The Substrate are re-recorded at their existing floors. A release note is included.

## Decision-point inventory

- `docs/STANDARDS-REGISTRY.md` — modify — 43 date tokens on 41 lines. Nothing else.
- `docs/specs/reports/standards-countdown-redate-family-review-2026-12-11.md` and `docs/audits/standards-countdown-redate-family-audit-2026-12-11.json` — add — the family review and its evidence record.
- `docs/standards-registry-area-audits.json` — modify — the Building, Shipping and The Substrate entries point at the new record; their floors are unchanged at 34/40, 5/7 and 16/26.

No runtime decision point is added or changed. No file under `src/` or `tests/` is touched.

## 1. Over-block

No block/allow surface is added. The existing countdown check keeps its behaviour; it will stop commits again after 22 March 2027 and after 19 April 2027 if the dates are left to pass.

## 2. Under-block

A re-date lets every named gap stay open for three or four more months. That is the cost of this change and the review report states it. Four of the gaps have a merged guard that does not yet fully answer its registry sentence; leaving them as open countdowns understates nothing and overstates nothing.

## 3. Level-of-abstraction fit

The dates live in the registry and the registry is where they are changed. The split by family uses the registry's own grouping, so standards that share an article or a family share a date.

## 4. Signal vs authority compliance

No block/allow surface. Nothing in this change holds blocking authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic is added. The one judgment made is whether each of four merged guards meets its registry sentence; each was read on main and the reasons are in the review report.

## 5. Interactions

- The direction guard in `standards-coverage --check` refuses each of the 34 changed articles until the owner's approving review on the pull request. That is expected and is not a defect of this change.
- A push after the owner approves dismisses the approval, so the reviewed commit must be the final one.
- `src/messaging/attentionRoutingMode.ts` stops the legacy per-item mode on 1 March 2027. That countdown's new date, 19 April 2027, falls after it.
- Specs for the four built guards say their countdowns close in "the single registry PR for the 21 Dec cliff". This change is not that closure; the closing text still has to be written and approved.
- The registry change needs a "Constitution counterpart:" line in the pull request description (One Constitution, Two Books Aligned). Whether the second book carries matching dates is not settled by this change.

## 6. External surfaces

None at run time. The registry ships in the package as a copied asset, so agents that read it see the new dates. No message, route or stored state changes. `docs/STANDARDS-REGISTRY.md` is on the protected list in `.github/CODEOWNERS`, so this change needs the code owner's approving review before it can merge.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable. No dashboard file, approval page or form is touched.

## 6c. Delight the user (Delight the User standard)

Not applicable: no screen is touched.

- Screenshots: no visible change — the change moves dates in registry text and refreshes review records, and nothing a person sees moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable in substance: text shipped with the release, the same on every machine. It emits no notices, holds no durable state and generates no links. No status, health, capabilities or channels answer changes.

## 8. Rollback cost

Revert the commit. No stored state, no migration, no user-visible regression. A revert is itself a registry edit and needs the owner's approving review, and it brings back the 21 December date that stops every commit.

## Conclusion

Safe to land as a registry change once the owner approves the pull request. Open points, stated not hidden: nothing is closed; four built guards still need registry wording before their countdowns can close; the same gaps come due again on the two new dates.

## Second-pass review (if required)

**Reviewer:** Ladder Compass's checker (non-author)
**Independent read of the artifact: CONCUR**

A non-author helper of the Ladder Compass session read the final uncommitted tree on 2026-12-11 (read-only) and concurred: no concrete harm from landing it and no false statement in any record; no required fixes.

- The registry diff is dates only: 41 lines, 43 date tokens (22 to 2027-03-22, 21 to 2027-04-19), nothing reworded, no 2026-12-21 left, no article split across the two dates.
- Each of the four "not closed" judgments was checked against the cited code on this tree and each stated gap is real.
- The new family record covers three families (Building, Shipping, The Substrate) and says plainly it is a date-only delta, not a new whole-family audit; its recorded hashes match the files.
- One effect the reader asked to have stated: re-recording restarts the non-blocking 90-day family review reminder for those three families. The next reminder moves from about 12 February (Shipping), 27 February (Building) and 6 March (The Substrate) to 11 March 2027 for all three.
- Checks run by the reader: the countdown check is clean, the required-audits check is OK, and the coverage check refuses on 34 items that are all owner-review (direction guard) refusals and none of another kind.

## Evidence pointers

The registry checks were run on the tree before and after the change; their results are in the release note. The family review report records a separate fact-check of its own claims by a reader who did not write it.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This change moves dates and fixes no defect.
