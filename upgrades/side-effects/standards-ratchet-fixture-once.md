# Side-Effects Review — The standards coverage ratchet test builds its fixture once

**Version / slug:** `standards-ratchet-fixture-once`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: standards-coverage-ratchet took a median 83 s in the Studio full runs after 14:32 PT on 11 Dec and is in the flaky history; its per-test setup ran four node script launches under the 10 s default hook limit — surface: tests/unit/standards-coverage-ratchet.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

The per-test beforeEach that built the healthy fixture repository (writing files and running scripts/standards-coverage.mjs four times through refreshAreaAudits) becomes a beforeAll with a 120 s timeout that builds it once into a template folder. beforeEach now copies the template into a fresh temporary folder with fs.cpSync and restores the audit counter to its post-build value. The template path is recorded right after its folder is created, before any script runs, and afterAll removes it only when set, so a setup failure (a script error or the 120 s limit) leaves no partial folder and no second error over the real one (Scaling's review, d1d40ff1). afterEach still removes each test's copy.

## Decision-point inventory

- None.

## 1. Over-block

None.

## 2. Under-block

Each test still starts from its own fresh copy, so no test can see another's writes. The copy holds the same bytes the per-test build wrote: the fixture is path-free (relative refs, content hashes, fixed timestamps), the script does not read file modification times, and its generated report is not read back (asserted by the existing test near line 1412). Folder modes after the copy are the default 0755 the per-test mkdir gave; the template holds no symlinks (the symlink tests create theirs after the copy, with relative targets).

## 3. Level-of-abstraction fit

The cost was repeated identical setup; building it once and copying is the smallest change that keeps per-test isolation.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

The setup now runs under an explicit 120 s limit instead of the 10 s default, removing a load-dependent failure path.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same 39 tests from the same fixture bytes, with about 156 fewer script launches per run.

## Screen

run-587 (Mini, 11 Dec evening): GREEN-FOCUSED, tsc 0, lint 0; standards-coverage-ratchet 31.5 s (Turns 1ec2309f).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 3c317096-0c09-431a-bfea-4c883dc6a54f, harm-only, one round: "CONCUR on exact tree d0596407ce1613378c60e0179ab3553dae62f4c6. The template path is recorded immediately after mkdtempSync, before fixture writes or script runs, and afterAll now guards the cleanup. ..."
