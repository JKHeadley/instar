# Side-Effects Review — Related work sections for three specs and one parent-principle line

**Version / slug:** `spec-related-work-paperwork`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** Increasing Throughput (echo-increasing-throughput), CONCUR (9d99b2f2)

## Summary of the change

Documentation only. `docs/specs/watchdog-heal-keeps-version.md`, `docs/specs/claude-md-reference-layout.md` and `docs/specs/local-verify-import-related-rerun.md` each gain the "## Related work" section the commit check's related-work preflight reads (a related-work-json block covering the five sources), plus the matching `related-work-review-sha256` frontmatter stamp. Both were generated and validated by `skills/spec-converge/scripts/related-work-preflight.mjs`. `docs/specs/paperwork-warn-switch.md` gains `parent-principle: "A Safeguard Must Leave a Benefit"`, an exact heading in docs/STANDARDS-REGISTRY.md. These were owed after the cars that landed these specs (CMT-3249, CMT-3230 and car -28) passed with a warning.

## Decision-point inventory

None. No code changes.

## 1. Over-block

None.

## 2. Under-block

paperwork-warn-switch.md is still tier 1 without review-convergence or approval lines. Adding them without a real review would claim one that did not happen, so they are left out.

## 3. Level-of-abstraction fit

The sections live in the specs they describe, in the format the existing preflight validates.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

Open PR #4442 edits local-verify-import-related-rerun.md. Whichever lands second must recompute that spec's related-work stamp.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: documentation.

## 8. Rollback cost

Revert the commit. No state.

## Screen

Documentation only: no test imports these files. The commit check's related-work preflight validated each section when it was generated.

## Class-Closure Declaration

The class is "a spec landed with a paperwork warning, so the missing section was owed afterwards". This closes the three owed Related work sections and the one parent-principle line. Remaining member: docs/specs/stop-gate-time-budget.md (CMT-2817) and docs/specs/timer-log-reads.md (open PR #4445), both due on Fri 11 Dec.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 9d99b2f2, harm-only, one round.
