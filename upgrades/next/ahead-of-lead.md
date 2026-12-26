<!-- bump: patch -->
# A test machine can install a release beside its leading machine

## What Changed

On a machine that runs tests for another one, `POST /updates/apply-exact` accepts `"aheadOfLead": true`: an installer that has stopped the leading machine can install the same newer release on both at the same time. Without it the rule is unchanged.

## What to Tell Your User

Nothing changes for you by itself. If you run tests on several computers, your agent can now update them at the same time instead of one after the other.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on our own machines on 25 December 2026: the test machine began when the leading one was ready and needed 52 more seconds.
