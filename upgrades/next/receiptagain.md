# Instar stops retrying a local letter once delivery is confirmed

## What Changed

When a letter to another agent on the same computer is retried, Instar uses the same authenticated local route when available. Once the receiving server confirms the letter reached a session, Instar stops retrying it and continues waiting for an answer. A letter that is still queued remains eligible for retry. An older receiver or a lost receipt can still result in another copy within the existing retry limit.

## What to Tell Your User

No action is needed.

## Summary of New Capabilities

Existing delivery behavior is corrected.
