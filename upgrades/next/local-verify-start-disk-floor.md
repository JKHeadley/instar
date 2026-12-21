# Waiting for Space Before a Local Check Starts

<!-- bump: patch -->

## What Changed

The verification coordinator checks available disk space before starting a queued run locally. If the disk is low or the measurement fails, the job stays queued. A peer can still take eligible work. The coordinator checks again on the next scheduling pass.

## What to Tell Your User

When disk space is low, a waiting check stays available to another machine and can start locally once space returns.

## Summary of New Capabilities

This corrects the start decision for existing verification jobs. The coordinator reads `monitoring.localVerify.localStartMinFreeKiB` at startup. The default is 33,386,660 KiB. Set a positive safe integer in KiB to choose a different minimum. Missing or invalid values use the default.

## Evidence

Tests cover low space, unreadable storage, recovery at the minimum and checks reserved for the coordinator. After installation, confirm the minimum in the coordinator’s startup record.
