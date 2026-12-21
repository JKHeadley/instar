# Finishing verification on a slow connection

<!-- bump: patch -->

## What Changed

The coordinator can wait up to 45 seconds for GitHub to confirm that a tested change is still open. It continues checking other work after six seconds.

## What to Tell Your User

A completed test run can now get through on a slower connection. No action is needed. If the change moves while the coordinator waits, it checks again before accepting the result.

## Summary of New Capabilities

The coordinator keeps one completion request per assignment. The worker still has to prove which tests it ran and which files it tested.

## Evidence

The peer verification tests exercise a response after 38 seconds and expiry at 45 seconds. The service tests check the pull request identity and branch.
