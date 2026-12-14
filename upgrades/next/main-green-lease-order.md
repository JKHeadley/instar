<!-- bump: patch -->

## What Changed

A late check could replace a newer verified result after the coordinator regained control of the queue. The coordinator now checks the order of the commits even after its temporary credit list resets.

## What to Tell Your User

When two checks finish out of order, the newer verified version stays in place. This helps avoid repeating a full check. No settings need to change.

## Summary of New Capabilities

If another machine tested a version missing from local history, the coordinator can compare the exact commits on GitHub. It keeps the saved result when the order is uncertain.

## Evidence

Tests cover both directions after a lease change, unavailable history and a peer several commits ahead. They also check that an unrelated or earlier result cannot replace a newer one.
