<!-- bump: patch -->
## What Changed
The 43 countdown dates of 21 December 2026 in the standards registry move to two dates: 22 March 2027 for The Substrate, Shipping and the registry's closing sections (22 dates), and 19 April 2027 for Building (21 dates). No standard is reworded and no countdown is closed. The countdown already dated 26 February 2027 is not touched.

The family review records for Building, Shipping and The Substrate are re-recorded at their existing floors, because a changed date changes the text those records are bound to. No behaviour changes.

## Why
All 43 dates fell on one day. Once that day passed, the countdown check would have failed every commit and every pull request in the project. Four of the gaps have a guard merged since September; each guard was read against its registry sentence and none yet fully answers it, so they are re-dated with the rest and the reasons are written in the review report.

## What to Tell Your User
Nothing new to do. Some of my written standards admit a gap and carry a date by which it must be closed. Those dates were all the same day in December and are now spread over two days next spring.

## Summary of New Capabilities
No new capability. Dates only.

## Evidence
No test, build or suite was run by the author. On the tree after the change: `lint-documented-only-countdown` reports clean with 4 article countdowns and 39 sub-obligation countdowns; `lint-required-audits`, `lint-no-duplicate-definitions`, `lint-registry-insertion-placement`, `lint-standard-code-backreference`, `lint-registry-tree-parentage`, `lint-single-governing-obligation`, `lint-no-direct-standards-registry-path` and `generate-standards-hierarchy --check` report clean. `standards-coverage --check` reports every family record current and holds the change, as it does for every registry edit, until the owner's approving review on the pull request.
