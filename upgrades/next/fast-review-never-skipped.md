<!-- bump: patch -->

## What Changed

Agents now carry one more note in their instructions about design work under a deadline. When a design is wanted quickly, the agent starts its review at once and uses the fastest review the current rules allow, but never skips a required check or reviewer. Every design it shares opens with exactly one status: "unreviewed draft" (no review yet, or changed and not yet re-reviewed), "draft under review" (with what remains and when the next update comes), or "converged" only when its review record matches that exact content, with any gap the record discloses. When unsure it uses the less-reviewed label, and it never asks for approval on an early draft. The note is delivered through the existing feature-notes registry, so new and updated agents get the same text, including the Codex and Gemini copies.

## What to Tell Your User

When you ask for a design in a hurry, I will start reviewing it straight away instead of skipping review to save time. If I show it to you early, the top line tells you whether it is unreviewed, still under review, or converged (its review finished, with any gap noted), so you know how much to rely on it.

## Summary of New Capabilities

Early-shared designs open with a clear review status, and a deadline no longer reads as permission to skip review.

## Evidence

Spec convergence report at `docs/specs/reports/fast-review-never-skipped-convergence.md`. The awareness registry test checks the entry's format; the instruction-document size test checks the budget.
