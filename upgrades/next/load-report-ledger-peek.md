<!-- bump: patch -->

## What Changed

The machine-load check that runs every 15 seconds no longer reads the whole test-runner event log to find out whether the test runner is full. It now reads only the settings and holders files that answer it. Reading the event log elsewhere now goes backwards from the end, only as far as the lines needed, instead of reading up to 5 MB at once.

## What to Tell Your User

Machines that run tests should freeze less often. You don't need to do anything.

## Summary of New Capabilities

A cheaper "is the test runner full" check for timed callers, and a bounded read of the test-runner event log.

## Evidence

- A Laptop CPU profile from 27 Nov 2026 put 46% of a 37 s event-loop block in readLedgerTail, called every 15 s from the machine-load report. That Laptop's ledger was 4.8 MB on 29 Nov.
- Unit tests: suiteSaturated() equals status().suite.saturated on a free and a full lane, and never opens the ledger. readLedgerTail equals the old whole-file read on every tested file shape, and reads at most 64 KiB for a 50-line tail of a 5 MB ledger.
