<!-- bump: patch -->
Change class: correction — corrects: #3739 inventory item 9 — surface: A local verify run now keeps its own failed outcome and reason when recording a failure-evidence capture fault makes the logger throw.
Side effects: upgrades/side-effects/local-verify-capture-log-fault.md

## What Changed
When a local verify run fails and saving its private failure details also fails, the run writes a short note about that to its log. If writing that note failed too, the error could escape and replace the run's real result. The note is now written safely, so the run's own failed result and reason are always kept.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
None. A robustness fix in local verification diagnostics.
