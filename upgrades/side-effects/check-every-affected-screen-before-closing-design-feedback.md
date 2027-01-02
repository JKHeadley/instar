# Check every listed platform before closing a design complaint: side effects

**Change class:** correction — corrects: observed: the Work Board accepted an agent completion claim with the Mac comparison missing from the main branch in a three-platform test. — surface: Work Board agent completion claims

Tier 1. Runtime file: src/core/WorkBoardService.ts, src/designGate/feedbackClosure.ts, src/data/awareness/design-feedback-cards.md. Test file: tests/unit/WorkBoardService.test.ts, tests/integration/work-board-routes.test.ts, tests/e2e/work-board-alive.test.ts, tests/fixtures/feedbackCardRepo.ts.

- **Harm removed.** An agent could close one complaint after checking only two of three affected platforms.
- **Smallest change.** Check the linked feedback entry on the existing agent completion path and keep each valid progress record.
- **Left out on purpose.** Automatic complaint detection, screenshot collection, migration of old records and a daily sweep remain outside this change.
- **Over-block and under-block.** An incomplete record delays closure even if the fix shipped. An omitted platform can escape review. The agent can correct the record and retry.
- **Failure.** If the server cannot read main, it explains the missing proof and keeps the card open. Valid evidence remains saved.
- **Does the server wait?** The service reads Git locally with a two-second timeout per command. No remote fetch or background polling is added.
- **Layer and authority.** Existing ownership and approval checks remain in force. Recording evidence gives no new authority. The request gate retains responsibility for linked promises. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server reads one local snapshot of canonical main. A stale snapshot can delay a valid claim or accept a withdrawn result. Refresh the reference and retry. Reopen a card closed on obsolete evidence.
- **External surfaces.** The Work Board returns the reason a claim failed. A successful evidence write can also explain why the card remains open. No message goes to the reporter.
- **Rollback.** Revert the commit. Existing evidence remains saved. Previously completed cards stay closed.
- LIVE: On an isolated installed sample, link two entries. Check that a missing Mac result in the second keeps the card open and names that entry. Confirm that removing its link fails while bound, both complete records permit closure and an open promise still defers it. Check that a review-only entry still needs all comparisons and that a mixed entry names the rule requiring a test.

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

## Framework generality

The existing Work Board uses a feedback link to select this check. Other cards keep their existing completion rules.
