# Side-Effects Review — Graph replication contexts test stops waiting on real drive flushes

**Version / slug:** `graph-replication-skip-real-fsync`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: an integration test file times out on a loaded verifier while waiting on real macOS full drive flushes for every row it certifies — surface: tests/integration/conversation-graph-replication-contexts.test.ts only`

This is a Tier 1 test-only change and is reversible. The author has not run it, because the coordinator owns the test slots.

## Summary of the change

A `beforeEach` in the test file replaces four flush calls with descriptor checks: `fs.fsyncSync` and `fs.fdatasyncSync` call `fs.fstatSync(fd)`, and `FileHandle.prototype.sync` and `datasync` (used through `node:fs/promises` by the source, transfer, custody and context stores) call `this.stat()`. The prototype is taken from one probe handle. A new `afterEach` calls `vi.restoreAllMocks()`, so the stubs never outlive a case. The CoherenceJournal captures `fs.fdatasyncSync` when it is built, which happens inside each case after the stub is in place.

## Decision-point inventory

- No production decision point changes. The test file is the only file touched.

## 1. Over-block

None. Nothing new is refused. A closed or invalid descriptor still throws, because fstat throws just as the real flush would.

## 2. Under-block

This file no longer exercises a real flush to physical storage. No case in it asserts on flush behaviour, and an in-process test cannot observe crash durability. Fsync fault injection stays covered by the files that spy on it, such as conversation-graph-member-loss-source, graph-custody-activation-pins and graph-default-boot. One named import of `fsyncSync` in ConversationGraphReplicationRuntime is not reached by the spy and keeps flushing for real; it runs only for the member-loss epoch file, rarely here.

## 3. Level-of-abstraction fit

The stubs live in the test only. Production durability code is untouched.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: this change adds no signal and no authority.

## 4b. Judgment-point check

None added.

## 5. Interactions

The two-page case spies on `witness.recover` and restores it itself; that spy is independent of these. The integration lane runs files one at a time, and the new `afterEach` restores the shared `FileHandle` prototype before the next file, so no other file sees the stub.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable; this changes a test only.

## 8. Rollback cost

Remove the added import lines, the `beforeEach` and the new `afterEach`. Nothing else needs repair.

## Conclusion

This removes the dominant per-row wait from a file that timed out three times on main without changing any assertion, row count or step. The saving is an estimate until a timed run confirms it.

## Screen

Mini repeat screen (Turns a996e9fe, 06:07 PT 11 Dec) on tree 4ee839fd, base c5b30640: tests/integration/conversation-graph-replication-contexts.test.ts, 10 runs in 2 waves of 5 in parallel under load, all 10 rc=0, each 'Tests 2 passed | 2 skipped (4)' (the 2 skipped are the env-gated scale proofs); tsc rc=0; lint rc=0. Restacked onto main 7a1302ff with an empty patch diff (Chief ac7e7261).

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message c1615ea1-b437-4f1a-bf3b-321d6747ff15, harm-only, one round: "I found no assertion in this file that depends on a physical flush or crash-durability behavior ... The flushes are therefore replaced with validity checks without removing an assertion this file makes. I found no concrete harm."
