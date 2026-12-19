# Smaller Recovery Installation Fixtures

**Change class:** capability — ladder: not applicable: no config flag, only recovery installation test fixtures and their checks change

## What this is

The recovery installation tests now copy fewer files while keeping a private folder for every case.

## What changes

The tests follow file references in the recovery software to decide which supporting files to copy. They still build and check a real recovery installation.

## Why it matters

Copying thousands of unused files also means deleting them after every case. Smaller folders reduce both jobs.

## How to undo it

Revert this test-only change to copy the entire core directory again. No setting or migration is involved.

## Seen before

- **Searched:** Recovery installation fixture changes in the side-effects records.
- **Found:** 2026-12-12 (recovery-fixture-setup, #4663).
- **Differs:** The earlier change reuses a verified runtime slot for identical inputs within a file. This change reduces the input files copied before the slot is built or reused.

## What to decide

Check that each test keeps its own files and the recovery software still starts.
