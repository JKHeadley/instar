# Side-Effects Review — Tests do not force file writes through to the drive

**Version / slug:** `group-light-file-flush`

**Change class:** no-behaviour-change — tests only: the common test setup answers a forced write (fsync) of a file without emptying the drive's cache

1. **Harm, and how often:** 139 product files force their writes through to the drive, as protection against a power cut. On macOS each forced write empties the cache of the whole drive, and other file work waits with it. Measured on 23 December 2026 on one Mac, four rounds of four: a plain small write took about 1 millisecond, and 18 to 28 beside four processes that force their writes. In six integration test files alone there were about 61,000 forced writes. On the main test machine 9 of 19 test workers were seen waiting in the system; that this is the reason is not shown.
2. **Smallest change:** about 35 lines in `tests/setup/light-sync.cjs`, which has done the same for database commits since #4843. Same switch, same guard test.
3. **Left out:** programs that a test starts itself; what a database still flushes by itself; the product code; any time limit; any test.

## What this composition holds

One member, which is this record. Plain explanation: `upgrades/side-effects/light-file-flush.eli16.md`.

## Summary

Tier 1. In the test process and its worker threads, `fsync`, `fsyncSync`, `fdatasync`, `fdatasyncSync` and an opened handle's `sync` and `datasync` do nothing when the descriptor is an open file or folder. In every other case the real call is made, so a closed descriptor or a pipe gives the same error as in production.

## Decision points

- **Why not a file of its own:** one place, one switch and one guard already exist for exactly this purpose.
- **Why no rule by file name or text:** an earlier draft kept the real call in test files that mention a flush. It missed a file that breaks flushes through a helper. A test's own replacement lies on top of this one, so no rule is needed.
- **Why only files and folders:** a forced write on a pipe fails, and a mere look at the descriptor would hide that.
- **Which setting removes it?** `INSTAR_TEST_FULL_SYNC=1`, for one test, one group of tests or a whole run.

## Side-effects questions

1. **Over-block:** none; it refuses nothing.
2. **Under-block, and what is lost:** a full run no longer reaches the drive's own answer to a forced write of a file, for example a drive that refuses it. The guard test still makes real ones, and so does every test under the switch. No test could show a power cut before either.
3. **Level of abstraction:** the common test setup, below the code under test.
4. **Signal vs authority:** none. It decides nothing.
5. **Interactions:** tests that count or break forced writes put in their own function, as before; all of them were run. Real waiting time disappears, so a test that relied on a slow write would show it.
6. **External surfaces:** none. No installed file changes.
7. **Multi-machine posture:** the same on every machine. On Linux a forced write is cheaper, so the gain there is smaller.
8. **Rollback cost:** revert the commit, or set the switch.

## Self-action

unbounded-self-action: closure n/a. No loop, timer or retry.

## Seen before

- **Searched:** the test setup and helpers, the pull requests, and the notes of the session for small failures.
- **Found:** #4843 (databases, in main). `tests/integration/conversation-graph-replication-contexts.test.ts` does the same for itself. A draft of 20 December for files was held for two gaps: the rule by text, and the pipe. Both are closed here. That draft also showed no gain for `LocalVerifyService.test.ts`.

## Tests

`tests/unit/test-setup-light-sync.test.ts`, nine new cases: every way to force a write on an open and a closed file; both ways of an opened handle; no real call on a file and a real one on a pipe, counted in a child process; a test's own replacement on top.

On 23 December 2026 the 65 test files that force writes, count them or break them ran with this change on the test machine called the Mini: 1,528 cases passed, none failed, 3 are marked as pending.

A module that took its own reference to `fs.promises.open` in a `require` before the setup ran keeps the old one. Its handles still share the changed methods as soon as any other file has been opened the usual way; until then they force the write as in production.

## Second-pass review

**Reviewer:** Echo's session for small failures and big delays, not the author. Its reading is recorded with the hand-over.
