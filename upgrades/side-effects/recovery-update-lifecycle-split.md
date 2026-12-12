# Side-Effects Review — The recovery update lifecycle test file is split in two

**Version / slug:** `recovery-update-lifecycle-split`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: recovery-installation-update-lifecycle took a median 195 s (78 to 402 s) across 22 Studio full runs on 11 Dec, the second-slowest test file, building a full recovery slot 12 times in one file — surface: tests/integration/recovery-installation-update-lifecycle.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

tests/integration/recovery-installation-update-lifecycle.test.ts keeps the three tests that build a second slot (install then reload a new binary, refresh the main binding, roll back a rejected executable). A new file, tests/integration/recovery-installation-refusal-lifecycle.test.ts, holds the intentional-sleep authority test, the three identity cases, the restorer test and the untrusted-root test. Both carry the same fixture, byte-identical apart from the two-line header comment, including SLOT_SMOKE_TEST_TIMEOUT_MS from #4591.

## Decision-point inventory

- None. No test, assertion or fixture line changes.

## 1. Over-block

None.

## 2. Under-block

None: the same tests, each once.

## 3. Level-of-abstraction fit

Every test changes its own enrollment state, so setup cannot move to a shared beforeAll; the suite already keeps an identical fixture copy per sibling file by design.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

The fixture now exists in one more file, so a later fixture change must be made in each sibling; the header comment says so. The pending split of recovery-installation-lifecycle (car 50) touches different files.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same tests in two files the test line can run in parallel.

## Screen

run-584 (Mini, ended 17:17:05 PT, 11 Dec): GREEN-FOCUSED, tsc 0, lint 0 (Turns a76001d0).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 71c6eb37-5089-42fa-82ce-541d091831cb, harm-only, one round: "CONCUR on exact tree d4d186781ca20a43ff62df47a1647e5b234a1651. Against base f1a45195, the production test changes are a pure split: both files retain the same independent fixture setup ... and the moved test blocks preserve their original content."
