# Side-Effects Review — test fixtures make a real clone of the Node program on a Mac

**Version / slug:** `test-node-copies-are-real-clones`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** capability — ladder: not applicable: no config flag, test fixtures make a real clone of the Node program on a Mac where they wrote a full copy

## Summary of the change

Seven recovery test files give their fixture a private copy of the Node program, eight copies in all. They asked Node for an instant clone (`COPYFILE_FICLONE`). On macOS Node has none: it writes a full copy and says nothing, and its strict mode answers ENOSYS. The four recovery-installation files do this before each of their 15 tests, and the shared slot helper copies the same program again when it reuses a runtime folder.

A new test helper, `tests/helpers/cloneFile.ts`, makes a real clone with `cp -c` when the host is a Mac and the file is 8 MiB or larger. Every other copy is Node's, as before. The eight copies and the slot helper use it. No src file changes.

**Measured:** On the Studio on 2026-12-20, with the 119,168,512-byte Node 24 program and three copies from each of three Node programs: all nine Node copies asked to clone wrote 121 to 129 MiB and took 112 to 3,376 ms; all nine `cp -c` clones wrote about nothing and took 2 to 18 ms.

**Not known:** how much a full test run gains. That needs a run.

## Decision-point inventory

None in the product.

## 1. Over-block

`cloneFileSync` refuses an existing target on both paths. The eight copies go into a folder made for that test; the slot helper already refused one.

## 2. Under-block

None: the tests check what they checked before, on a file of their own.

## 3. Level-of-abstraction fit

One helper in tests/helpers. The product has the same option in several places; those are separate and unchanged.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- **Replaced modules.** These suites replace `node:child_process` and redefine `process.platform`. The helper loads the real module with require and asks the kernel's name through `os.type()`. A test holds the first.
- **A separate file.** A clone has its own inode, mode and content; a change to it never reaches the Node program. A test holds it.
- **No cloning file system.** `cp -c` then makes a normal copy itself.
- **Linux.** Unchanged: Node's own copy, which can clone there.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## Self-action

unbounded-self-action: none; none added: test only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** every use of `COPYFILE_FICLONE` in tests, src and scripts, and the recovery fixtures' history
- **Found:** none found: no earlier change notes that the option does not clone on a Mac
- **Differs:** the copy is made by the system's own tool, which does clone

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
