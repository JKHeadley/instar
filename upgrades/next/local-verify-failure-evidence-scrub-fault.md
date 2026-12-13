<!-- bump: patch -->
Change class: no-behaviour-change — This change adds one unit test proving that the failure evidence of a local verify run withholds a process's step label, output and unhandled-error messages when the shared credential scrubber throws, and it changes no production code.
Side effects: upgrades/side-effects/local-verify-failure-evidence-scrub-fault.md

## What Changed
A new test checks that the private failure details of a local verify run hide a failed process's text completely when the credential scrubber itself breaks.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
None. Test coverage only.
