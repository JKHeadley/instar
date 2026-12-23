<!-- bump: patch -->
## What Changed

The test queue can assign part of a split run to a small computer with a current booking and spare capacity. The full suite size rule still applies to ordinary jobs.

## What to Tell Your User

You no longer need to change a setting for every heavy job just to let a smaller computer help with a booked test run.

## Summary of New Capabilities

This corrects worker selection. It adds no settings.

## Evidence

One split run required a temporary override. The regression tests cover capacity checks and dispatch with and without a booking.
