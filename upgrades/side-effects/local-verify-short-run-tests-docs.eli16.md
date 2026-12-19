# Changes made of tests and documents get a shorter test run (plain-English overview)

**Change class:** capability — ladder: not applicable: the Chief of Staff ruled on 18 Dec 2026 (51638f33) that the short run ships live with a switch to turn it off (monitoring.localVerify.shortRunTestsDocs, absent means on), after one non-author read, so there is no dark stage

## What this is

Before a change lands, the test line runs every test, which takes many minutes. When a change only edits tests and documents, most of those tests cannot be affected by it. In the last 30 days such changes used about a tenth of all test time.

## What changes

For a change made only of test files and documents, the test line now runs only the tests that could notice it: the change's own tests, any test that names a changed file, and a fixed list of tests that read whole folders. Anything else in the change, a document that the product's own code reads, or anything it cannot read, means the full run as before. Most documents are read by the product's code, so the gain is mostly for changes made only of tests. A short pass lets the change merge, but it never counts as a full check anywhere. After landing, main still gets its full run.

## Why it matters

Small test and document fixes get through faster, which frees the test line for other changes.

## How to undo it

Turn the switch off, and every change runs in full again at the next test start. Or revert the change. Nothing stored needs repair.

## Seen before

- **Searched:** the Local Verify records for runs that pick a subset of tests
- **Found:** 2026-11-18 (local-verify-focused-preflight), a five-file focused run before the full run, never switched on; 2026-11-19 (local-verify-likely-failing-first), likely-failing files run first inside the full run; 2026-12-04 (local-verify-rule-tests-first), rule tests run first
- **Differs:** those reorder or front-load a full run; this replaces the full PR run with a selection, only for changes made of tests and documents, and the full run of main after landing stays

## What to decide

Nothing for the owner.
