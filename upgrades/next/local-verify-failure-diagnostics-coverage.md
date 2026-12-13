<!-- bump: patch -->
Change class: no-behaviour-change — This change adds an integration test, an end-to-end test, their shared fixture and an agent awareness note for the local verify failure diagnostics that landed in #4669, and it changes no production code.
Side effects: upgrades/side-effects/local-verify-failure-diagnostics-coverage.md

## What Changed
The private failure details a local verify run keeps when it fails now have integration and end-to-end tests, and agents get a short note on where those details are and how to read them.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
Agents know to read the failed process output and the raw report copies in a failed verification checkout, and that a missing count is unknown rather than zero.
