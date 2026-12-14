<!-- bump: patch -->

## What Changed

A test-suite check that keeps the list of whole-source scan tests no longer mistakes a test that reads one source file for one that scans the whole source folder. No product behaviour changes.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None.

## Evidence

tests/unit/whole-src-scan-tests-ratchet.test.ts (the heuristic and four new cases).
