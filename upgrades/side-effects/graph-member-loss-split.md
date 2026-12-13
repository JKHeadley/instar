# Side-Effects Review — The slowest integration test file is split in two

**Version / slug:** `graph-member-loss-split`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: graph-owner-member-loss-execution took 226.6 s in one file in the 11 Dec 14:43 Studio main check, the slowest integration file, so no lane split could finish faster than it — surface: tests/integration/graph-owner-member-loss-execution.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

tests/integration/graph-owner-member-loss-execution.test.ts keeps eight cases (empty, pending, committed, denied-pending, committed-lost-host, committed-lost-host-slow, refused-committed-local-deny, pin-priority-deny). A new file, tests/integration/graph-owner-member-loss-execution-resume.test.ts, runs the other nine (cold-native-pending, renewed-native-pending, post-act-pending, creation-erasure-resume, stream-final-mutation, stream-final-missing, stream-final-barrier, settlement-owner-revocation, upload-owner-revocation). Both call the same runGraphMemberLossProductionEntry helper with the same test name and 120 s timeout.

## Decision-point inventory

- None. No case, helper or assertion changes.

## 1. Over-block

None.

## 2. Under-block

None: 8 + 9 = 17 cases, the same as before.

## 3. Level-of-abstraction fit

Each case already builds its own fixture (two identities, a witness store, two replication runtimes and two peer servers), so they cannot share setup safely; splitting the file is the change that lets the test line run them in parallel parts.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

In a single-process integration run (fileParallelism false) the two files still run one after the other, at about one extra second of module load. In the local test line, whose integration lane runs in balanced parts, the halves can land in different parts. Only historical trace records name the old file; nothing reads them for selection.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same 17 cases, in two files the test line can run in parallel.

## Screen

run-580 (Mini, 16:38-16:46 PT, 11 Dec): GREEN-FOCUSED, tsc 0, lint 0. graph-owner-member-loss-execution.test.ts 37.0 s, graph-owner-member-loss-execution-resume.test.ts 45.4 s, both passed (Turns bffda41a).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message cd878694-592c-4725-a2dc-712013f1a6cc, harm-only, one round: "CONCUR on exact tree e32e1203bd72791c21bfc7ca54bde41385ee4316 on f1a45195. Static review: the diff only repartitions the existing 17 it.each cases into 8 and 9, preserving the helper, names, and 120-second timeout. Each case creates its own fixture ... I found no concrete harm."
