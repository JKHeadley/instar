<!-- bump: patch -->

## What Changed

Local Verify now allows integration tests up to 60 minutes per group. The overall active work limit remains two hours.

## What to Tell Your User

A slow integration test run can finish even if it needs more than 45 minutes. A stuck group still times out after an hour.

## Summary of New Capabilities

The verifier gives integration tests the same time limit as unit and end-to-end tests.

## Evidence

The verifier tests exercise a 59-minute run and a timeout just beyond the hour.
