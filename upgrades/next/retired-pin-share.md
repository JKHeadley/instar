# A removed computer stops using its share of the PIN limit

<!-- bump: patch -->

## What Changed

With the shared dashboard PIN limit enabled, a computer used to count itself even after its own registry showed that it had been removed. It now saves a zero allowance when it reads that entry. Other computers keep their existing limits.

## What to Tell Your User

When a computer sees that it has been removed, it stops accepting dashboard PIN sign-ins from new browsers under the shared limit. You can still use a recognized browser or sign in locally. Pairing again in the same folder leaves the new-browser allowance at zero until the computers can agree on a new allocation.

## Summary of New Capabilities

This corrects how an existing limit is applied. It does not redistribute attempts.

## Evidence

The tests use temporary settings to check a retirement, a restart and sign-in through the dashboard. They distinguish a retirement from an absent entry, a pending pairing and an unreadable list. No live incident is claimed.
