<!-- bump: patch -->
## What Changed

The local verifier can run up to four independent checks together after the build. The check that writes a report runs alone.

## What to Tell Your User

You may spend less time waiting for a change to be checked. Every required check still has to pass.

## Summary of New Capabilities

Independent checks can share the available processing time. When the list changes, checks run one at a time again.

## Install

Install matching verifier versions on cooperating machines. There are no new settings or data migrations.

## Verification

Compare the elapsed time from the end of the build to the start of tests on comparable full runs. Confirm that a failed check still prevents tests from starting.

## Rollback

Revert this change and reinstall matching verifiers to restore serial order.
