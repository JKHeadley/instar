# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The two reviews every Instar change already passes now ask one more question: what is the simplest route, and does each added check earn its place?

- The side-effects form has a section for it. Each check names the harm it prevents, the ordinary work it can stop, and what happens without it. Where a second pass runs, its reviewer rules keep or cut.
- The spec review report has the same section, filled by the lessons-aware reviewer, whose existing question about restrictions now ends in a verdict.
- A flag from the constitution check can no longer be filed as a leftover without a change or a stated reason.
- Existing agents receive the new wording in their `.claude` skills folder on update. A stock file is replaced whole, including any lines added to it; a file without the stock heading is left alone. The `.instar` and `.agents` copies receive the spec-converge reviewer and report templates only.

## What to Tell Your User

Nothing changes in daily use. When I build or change my own safety checks, my review now has to show that each one prevents a real problem and doesn't get in the way of ordinary work.

## Summary of New Capabilities

None at run time. The two development reviews ask whether each added check earns its place.

## Evidence

- tests/unit/PostUpdateMigrator-changeClassProducers.test.ts: older stock copies receive the question once, and a second run changes nothing.
