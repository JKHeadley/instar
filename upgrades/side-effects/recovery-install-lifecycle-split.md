# Side-Effects Review — The recovery installation lifecycle test file is split in two

**Version / slug:** `recovery-install-lifecycle-split`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: recovery-installation-lifecycle took a median 173 s (77 to 372 s) across 22 Studio full runs on 11 Dec, building a full recovery slot 11 times in one file — surface: tests/integration/recovery-installation-lifecycle.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

tests/integration/recovery-installation-lifecycle.test.ts keeps three tests; a new file, tests/integration/recovery-installation-control-lifecycle.test.ts, holds the other five. Both carry the same fixture (hoisted mocks, owned interpreter wrapper, per-test enrollment in beforeEach), byte-identical apart from the two-line header comment that now names all three sibling files.

## Decision-point inventory

- None. No test, assertion or fixture line changes.

## 1. Over-block

None.

## 2. Under-block

None: the same 8 tests, each once.

## 3. Level-of-abstraction fit

Every test changes its own enrollment, holds, admission database and plists, so enrollment cannot move to a shared beforeAll; the suite already keeps an identical fixture copy per file by design (its own header comment), so a split follows the existing pattern.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

The fixture now exists in three files (with update-lifecycle), so a later change to it must be made in all three; the header comment says so. The pending recovery smoke car (#4591) does not touch this file.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same 8 tests in two files the test line can run in parallel.

## Screen

run-581 (Mini, ended 16:53 PT, 11 Dec): GREEN-FOCUSED, tsc 0, lint 0. recovery-installation-lifecycle.test.ts 15.6 s, recovery-installation-control-lifecycle.test.ts 20.3 s (Turns 3bac459e).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message c2d5cc6b-b45a-4c70-b45f-f556abe0ec3f, harm-only, one round: "CONCUR on car 50, exact tree 934f29485ae44d863edeed22a735ca6770a44879 on f1a45195. The original eight integration cases remain present exactly once: three in the original file and five in the new sibling. ... separate Vitest workers do not share the host maps or launchctl mock state."
