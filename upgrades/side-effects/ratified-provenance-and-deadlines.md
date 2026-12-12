# Side-Effects Review — two ratified Substrate articles join the standards registry

**Version / slug:** `ratified-provenance-and-deadlines`
**Date:** `2026-12-12`
**Author:** `echo`
**Second-pass reviewer:** `two independent readers that wrote none of it, see below`
**Change class:** `Change class: no-behaviour-change — two ratified articles in the standards registry, the review records bound to its text, and one test's article count; no code path, switch or setting changes`

Tier 1. Registry text, review records and one test expectation. No test, build or suite was run by the author.

## Summary of the change

`docs/STANDARDS-REGISTRY.md` gains two articles in The Substrate that the owner approved on 1 December 2026: *Claims Carry Their Evidence and Its Limits* (under *Verify the State, Not Its Symbol*) and *Deadlines Reflect the Work and the Wait* (under *Self-Unblock Before Escalating*). The change was first prepared on 2 December and never landed; this is the same rule text carried onto current main, replacing that pull request. The Substrate family review is recorded afresh against the final text. A release note is included.

## Decision-point inventory

- `docs/STANDARDS-REGISTRY.md` — modify — two articles added at the end of The Substrate, one "Tree node beneath it" line under each parent, and the generated hierarchy block (53 relations).
- `docs/specs/reports/ratified-provenance-and-deadlines-family-review-2026-12-12.md` and `docs/audits/ratified-provenance-and-deadlines-family-audit-2026-12-12.json` — add — the family review and its evidence record.
- `docs/standards-registry-area-audits.json` — modify — The Substrate entry points at the new record; its floor is unchanged at 16/26.
- `tests/unit/standards-coverage-ratchet.test.ts` — modify — requires both new titles and expects 107 articles where it expected 105.

No runtime decision point is added or changed. No file under `src/` is touched.

## 1. Over-block

No block/allow surface is added. The countdown check now counts two more dated gaps (6 article countdowns); it will stop commits after 22 March 2027 if those two are left to pass, as it already would for the rest of The Substrate.

## 2. Under-block

Both articles are admitted gaps: nothing checks at run time that an agent's claim carries its evidence or that a deadline names its wait. The registry says so, with a date. The two articles are not on the countdown check's required list, so removing their date line later would not fail that check; the review report states this.

## 3. Level-of-abstraction fit

Each article sits under the parent whose demand it applies to a new subject: claims an agent relies on (under the article about checks and their symbols) and time estimates (under the article about solving a blocker first). Neither restates its parent's obligation.

## 4. Signal vs authority compliance

No block/allow surface. Nothing in this change holds blocking authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic is added. The judgment made is whether each article fits its family without colliding with a neighbour; the findings are in the review report.

## 5. Interactions

- The direction guard in `standards-coverage --check` names five items until the owner's approving review on the pull request: the two added articles, and "direction undeclared" on three existing ones (*Self-Unblock Before Escalating* and *Verify the State, Not Its Symbol*, which each gain a name-back line, and *Session Input Is a Principal*, whose prose is unchanged but which was the family's last article before the two were placed after it). The owner's review covers all five. That is expected and is not a defect of this change.
- A push after the owner approves dismisses the approval, so the reviewed commit must be the final one.
- A second registry change in preparation adds one Interaction article and edits the same generated count line and the same test count. Whichever lands second regenerates the hierarchy block and sets the count to 108.
- The registry change needs a "Constitution counterpart:" line in the pull request description (One Constitution, Two Books Aligned); the second book already carries the approved text as its Rules 130 and 131.
- The earlier pull request for these articles is superseded by this one and is to be closed once this is open.

## 6. External surfaces

None at run time. The registry ships in the package as a copied asset, so agents that read it see the two articles. No message, route or stored state changes. `docs/STANDARDS-REGISTRY.md` is on the protected list in `.github/CODEOWNERS`, so this change needs the code owner's approving review before it can merge.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable. No dashboard file, approval page or form is touched.

## 6c. Delight the user (Delight the User standard)

Not applicable: no screen is touched.

- Screenshots: no visible change — the change adds registry text and review records, and nothing a person sees moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable in substance: text shipped with the release, the same on every machine. It emits no notices, holds no durable state and generates no links. No status, health, capabilities or channels answer changes.

## 8. Rollback cost

Revert the commit. No stored state, no migration, no user-visible regression. A revert is itself a registry edit and needs the owner's approving review.

## Conclusion

Safe to land as a registry change once the owner approves the pull request. Open points, stated not hidden: both articles are documented-only until 22 March 2027; the test's count of 107 is reasoned, not yet observed; the two articles are not on the countdown check's required list.

## Second-pass review (if required)

**Reviewer:** two independent readers who wrote none of this change. Concur.

The family review was done by a reviewer who did not write the articles but did write these records and one fix. A first independent reader then read the whole staged change and concurred with fixes: the lines recording the approval carried links and document numbers that do not belong in a public repository, and the reviewer lines were unfilled. The approval lines were rewritten in plain words, and the smaller wording points were taken. A second independent reader read the difference between the two versions: only the two approval lines changed in the registry, the recorded hashes hold, the registry checks pass, and it asked for this section to be filled and three wordings in the notes to be made exact, which is done here. Neither reader could check the owner's approval itself; that is the owner's approving review on the pull request.

## Evidence pointers

The registry checks were run on the final tree; their results are in the release note and the family review report.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This change adds two approved articles and fixes no shipped defect.
