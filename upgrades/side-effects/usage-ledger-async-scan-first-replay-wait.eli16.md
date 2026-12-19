# A Test Waits for the Row It Checks

**Change class:** capability — ladder: not applicable: no config flag, the change only lets one unit test wait for the first replayed row instead of assuming the first scan tick reaches it

## What this is

One test of the usage ledger checks that, after a restore, the ledger replays a file's records step by step. It assumed the first scan step always reaches that file. Each step has a time limit, though, and other files come first, so on a busy machine the first step can stop early.

## What changes

The test keeps scanning, up to 10 steps, until the file's first record appears. It then checks that record exactly, as before. The ledger itself is not changed.

## Why it matters

The test failed once on the Studio under a full eight-worker run: the first scan step returned no record. This time limit is the likely reason, but the cause is not confirmed.

## How to undo it

Revert the change.

## Seen before

- **Searched:** Earlier usage-ledger reviews and the unsteady-test list.
- **Found:** 2026-11-13 (usage-ledger-async-scan, #3136) and 2026-11-27 (#3999, which added this test).
- **Differs:** Those built the scan. This one fixes the test's assumption.

## What to decide

No action is needed from the owner.
