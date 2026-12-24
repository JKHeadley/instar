## What Changed

The standards registry gains *Every Warning Has a Path*, with the wording from #2826 and instar-2 #193 (open), naming the checks that enforce it. `src/monitoring/healthIssues.ts` names the standard back. No behaviour changes.

The exact rule is: “Anything shown to a person that says something is wrong or needs them carries an immediate path to act: a direct link or button to the exact item, the fix when one exists, and a way to ask the agent about it. A status word appears only when it is true for that person; internal notes stay in a quiet details path and never raise a count. An unknown state says it is unknown and never reads as healthy.” The named checks are the console warning-path test, the health-issue classification and the first-screen test; according to instar-2 #193, `WarningPathsLintTests` in the Instar iPhone app does the same there.

## What to Tell Your User

My rulebook now says: anything telling you something is wrong must give you a way to act on it. Nothing you use changes because of this.

## Summary of New Capabilities

No new capability. A written standard for what a warning owes the person, tied to the console and app checks.

## Evidence

#2826 records the observed screen on 5 November 2026: every agent showed “Degraded,” one agent had 13 internal reasons behind that word, and no warning offered a path to act. The registry now names the existing console warning-path, iPhone warning-path, health-issue classification, and first-screen checks.

The registry count and alignment map are read by `tests/unit/standards-coverage-ratchet.test.ts` and `scripts/lint-alignment-map-counts.mjs`. The hierarchy and placement are read by `scripts/lint-registry-tree-parentage.mjs` and `scripts/lint-registry-insertion-placement.mjs`. The back-reference is read by `scripts/lint-standard-code-backreference.mjs`. Main also checks `tests/unit/standards-registry-applied-through.test.ts`, `tests/unit/standards-registry-asset.test.ts`, `tests/unit/standards-direction-review-approval.test.ts`, `tests/unit/standards-enforcement-auditor.test.ts`, `tests/integration/standards-coverage-route.test.ts`, and `tests/e2e/standards-coverage-lifecycle.test.ts`.
