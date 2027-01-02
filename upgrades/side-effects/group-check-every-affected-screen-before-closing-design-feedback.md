- **Harm:** An agent could close one complaint after checking only two of three affected platforms.
- **Smallest change:** Check the linked feedback entry on the existing agent completion path and keep each valid progress record.
- **Left out on purpose:** Automatic complaint detection, screenshot collection, migration of old records and a daily sweep remain outside this change.

# Side-Effects Review — Group: check every listed platform before closing a design complaint

**Version / slug:** `group-check-every-affected-screen-before-closing-design-feedback`

**Change class:** correction — corrects: observed: the Work Board accepted an agent completion claim with the Mac comparison missing from the main branch in a three-platform test. — surface: Work Board agent completion claims

## Summary of the change

When an agent tries to finish a linked design complaint, the Work Board checks every linked feedback entry at one revision of main. It looks for the matching card and source, a diagnosis, the design rules learned from it, evidence of a regression check and a passing comparison for each listed platform. The version seen must include the fix. A missing comparison keeps the card open. The response names the first incomplete entry and tells the agent what to supply. Valid progress stays saved. A review alone is sufficient only when every rule the entry added or sharpened calls for visual review. The platform comparisons still apply.

## Composition

The single member is upgrades/side-effects/check-every-affected-screen-before-closing-design-feedback.md, with its plain record upgrades/side-effects/check-every-affected-screen-before-closing-design-feedback.eli16.md and its release fragment upgrades/next/check-every-affected-screen-before-closing-design-feedback.md.

## Decision-point inventory

Allow several feedback links. Keep each link while its record names the card. Check all entries against one revision of main on completion. Attempt completion after the last eligible item and defer linked promises to the request gate. Review only requires all rules added or sharpened by the entry to specify review. A mixed entry identifies the rule needing a test.

## 1. Over-block

Stale records may delay closure. The owner retains the existing decision controls.

## 2. Under-block

An omitted platform can escape review. The check reads recorded results and cannot establish whether someone opened a screen or ran a test. A machine rule requires a test. An outside service cannot supply the Web test because the server cannot inspect it. Design Standards records any external-only evidence gap on the affected open card. Registry changes alone do not count. External app-only tests must be marked as unverified.

## 3. Level-of-abstraction fit

Simplest sound route: The existing work service owns completion. A separate parser reads evidence from one main revision.

## Framework generality

The existing Work Board uses a feedback link to select this check. Other cards keep their existing completion rules.

## 4. Signal and authority

Existing ownership and approval checks remain in force. Recording evidence gives no new authority. The request gate retains responsibility for linked promises. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

When a linked promise exists the evidence path defers to the request gate. If all promises are already delivered, the agent can claim completion again.

## 6. External surfaces

The Work Board returns the reason a claim failed. A successful evidence write can also explain why the card remains open. No message goes to the reporter.

## 7. Multi-machine posture

Each server reads one local snapshot of canonical main. A stale snapshot can delay a valid claim or accept a withdrawn result. Refresh the reference and retry. Reopen a card closed on obsolete evidence.

## 8. Rollback cost

Revert the commit. Existing evidence remains saved. Previously completed cards stay closed.

## Conclusion

The service retains progress while refusing incomplete agent claims. The three-platform test checks that a complete first entry cannot hide a missing Mac comparison in the second entry, even if a working copy contains it.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. This change narrows an existing completion action on a linked card. It introduces no recurring action or external delivery.

## Evidence pointers

tests/unit/WorkBoardService.test.ts, tests/integration/work-board-routes.test.ts, tests/e2e/work-board-alive.test.ts, tests/fixtures/feedbackCardRepo.ts. The three-platform test checks that a complete first entry cannot hide a missing Mac comparison in the second entry, even if a working copy contains it.

## Seen before

- **Searched:** Work Board evidence, completion claims and the design feedback records.
- **Found:** On January 1, none of the 16 existing feedback entries on the release base or the checked main revision had the required comparison table. Each linked entry needs actual results before an agent can close its card.
- **Decision:** Reuse the existing evidence path and the canonical feedback record. Leave the decision to accept a fix with the person who reported it.

## Constitution check

The January 1 run checked 113 standards. The limit on the number of entries was removed. Each completion claim reads all linked records at one revision.

- Cross-machine consistency. Each refusal names the entry and includes the revision date when the revision could be read. A stale local reference can miss new evidence or retain withdrawn results. Refresh it and reopen a card closed on obsolete evidence. The checker could not resolve the standard number.
- Web regression evidence. The server reads the named test file on main. It cannot inspect an outside service. No external Web test was identified. A visual review suffices only when all rules added or sharpened in that entry require review. Every platform comparison is still required. A registry change alone does not qualify.
- Scope of future work. No external service integration is scheduled or required for a known case. If a complaint depends on external Web evidence, Design Standards records the evidence gap on that same open card. A separate test reference alone cannot close it.
- The service verifies records. Independent reviewers remain responsible for the comparisons. The check does not execute tests and explicitly distinguishes an external app test reported without verification.

## Second-pass review

**Reviewer:** One Decision Card. Design Standards recorded both independent readings on January 1.

**Verdict:** PASS by inspection on 18ac1475dbea8f81c0dcd2b9dcbf9a09751b2c29. The prior reading covered multiple links, refusals identifying the entry, and link removal. The final reading covers the review exception. Only rules the entry added or sharpened count for this exception. Every listed platform still needs a passing comparison. Test results and package review are separate.
