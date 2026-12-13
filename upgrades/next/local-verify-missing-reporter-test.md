<!-- bump: patch -->
<!-- internal-only -->
Change class: no-behaviour-change — An integration test exercises a failed process that omitted its error report. Only the test fixture, its test and records change.
Side effects: upgrades/side-effects/local-verify-missing-reporter-test.md

## What Changed

A test process can stop after its last test passes and before it saves the number of unexpected errors. A new integration test checks that verification still fails and keeps the reason for the crash. It also checks that the missing report stays absent while a different process in the same run has a saved report showing zero errors.

## Evidence

The integration case runs the verifier with a synthetic child that omits only its own error report. It checks the failed exit, private error output, raw lane copy, confirmed zero on the unit lane, cleanup and logs.
