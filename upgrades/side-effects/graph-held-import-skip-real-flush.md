# Side-Effects Review — Graph held-import test stops waiting on real drive flushes

**Version / slug:** `graph-held-import-skip-real-flush`
**Date:** `2026-12-14`
**Author:** `echo`
**Second-pass reviewer:** `Jobs (non-author)`
**Change class:** correction — corrects: observed: on 14 Dec 2026 one case of tests/integration/graph-source-paged-history-held.test.ts reached its 120 s limit in a full main run; the file waits on real drive flushes, which slow beside other test processes — surface: tests/integration/graph-source-paged-history-held.test.ts

This is a Tier 1 test-only change and is reversible.

## Summary of the change

A `beforeEach` in the test file replaces four flush calls with descriptor checks: `fs.fsyncSync` and `fs.fdatasyncSync` call `fs.fstatSync(fd)`, and `FileHandle.prototype.sync` and `datasync` call `this.stat()`. An `afterEach` restores all spies, and an `afterAll` checks that each of the four is the original: the two `fs` functions are captured when the file loads and the two `FileHandle` methods in `beforeAll`, all before the first spy. This is the block `conversation-graph-replication-contexts.test.ts` already carries on main, plus that restore check.

## Decision-point inventory

- No production decision point changes. The test file is the only code file touched.

## 1. Over-block

None. Nothing new is refused. A closed or invalid descriptor still throws, because fstat throws just as the real flush would.

## 2. Under-block

This file no longer exercises a real in-process flush to physical storage. No case in it asserts on flush behaviour, and an in-process test cannot observe crash durability. The `independent-process-deny` case starts a separate process, which flushes for real. Fsync fault injection stays covered by the files that spy on it.

## 3. Level-of-abstraction fit

The spies live in the test only. Production durability code is untouched; no production start can reach them, because nothing under `src/` changes and the spies are restored after every case (checked in `afterAll`).

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: this change adds no signal and no authority.

## 4b. Judgment-point check

None added.

## 5. Interactions

The shared helper spies on `ConversationGraphReplication.open` and a store's `save`, and restores each itself; those are independent of these. The integration lane runs files one at a time in one worker; the `afterEach` restores the shared `FileHandle` prototype before the next file, and the `afterAll` fails this file if it did not.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable; this changes a test only.

## 8. Rollback cost

Restore the file's previous version. Nothing else needs repair.

## Conclusion

Measured on the Mini: the file runs in 4.5 s beside two other shards instead of 14.3 s, close to its 3.4 s alone time, with every case and assertion unchanged.

## Seen before

- **Searched:** this file's and its sibling's history for changes to flush calls.
- **Found:** 11 Dec 2026, the same change for the sibling file tests/integration/conversation-graph-replication-contexts.test.ts in #4578 (the replaced flush calls this change copies); none earlier for this file (its history is #3768 and #3479, neither touching flushes).
- **Differs:** the file's flush calls are replaced by descriptor checks, restored after every case.

## Second-pass review

**Reviewer:** Jobs (non-author), 14 Dec 2026: CONCUR. Both cases and their assertions stay intact. Serial execution, per-case restoration and four final identity checks bound the spies. The child uses a fresh Node process and real file and directory syncs.
