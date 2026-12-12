# Side-Effects Review — The graph member-loss surface test file is split in two

**Version / slug:** `graph-member-loss-surface-split`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: graph-member-loss-surface took a median 93 s (78 to 103 s) in the Studio full runs after 14:32 PT on 11 Dec, 10 cases each building a full two-runtime fixture one after another in one file — surface: tests/integration/graph-member-loss-surface.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

tests/integration/graph-member-loss-surface.test.ts keeps surface-route, -resume, -before-native, -shown and -slow; the new tests/integration/graph-member-loss-route-recovery.test.ts runs -restart, -cancel, -left-out, -after-stage and -slow-lapsed. Both call runGraphMemberLossProductionEntry with the same test name and 120 s timeout, as the sibling execution-file split does.

## Decision-point inventory

- None.

## 1. Over-block

None.

## 2. Under-block

None: the same 10 cases, each once.

## 3. Level-of-abstraction fit

Each case builds its own fixture, so shared setup is not safe; a split is the change.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

Only historical trace records name the old file.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same 10 cases in two files the test line can run in parallel.

## Screen

run-586 (Mini, 11 Dec evening): GREEN-FOCUSED, tsc 0, lint 0; graph-member-loss-surface 23.0 s (Turns 1ec2309f).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 62e5b5a6-3b8b-4717-a9b0-394d183e57cb, harm-only, one round: "CONCUR on exact tree a5ba30a8b03424a1066525868b173493d70161ab. The change is limited to splitting the existing it.each list into two files: all ten cases are present once, with the same test title, production helper, and 120-second timeout. ..."
