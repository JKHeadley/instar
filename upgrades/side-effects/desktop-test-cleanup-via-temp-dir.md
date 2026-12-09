# Side-Effects Review: desktop helper tests clean up through a temp folder

**Version / slug:** `desktop-test-cleanup-via-temp-dir`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** Scaling the Test Line, CONCUR (6346c3be)

## Summary of the change

CMT-2933. Tests only. No file under src/ changes.

`tests/unit/MacDesktopHostIdentity.test.ts` and `tests/unit/desktop-displays.test.ts` write stand-in helpers into `dist/native`, because `MacDesktopHost.packagedBinary()` refuses a binary outside that folder. Their `afterEach` deleted those files with `SafeFsExecutor`, whose guard refuses deletes inside an instar source tree unless a Local Verify carve-out applies, and the tests built that carve-out only for `/.worktrees/.verify/` paths. In a plain checkout every macOS case failed in cleanup and left stray files.

Now `afterEach` makes a fresh `fs.mkdtempSync(os.tmpdir())` folder, renames only the files the test created into it, and removes that folder with `SafeFsExecutor.safeRmSync` in a `finally`. The path-sniffing `cleanupScope` helper is deleted.

## Decision-point inventory

None. No product decision point changes. SafeFsExecutor and SourceTreeGuard are unchanged.

## 1. Over-block

None. The product code is unchanged.

## 2. Under-block

None. The guard still refuses deletes in the source tree; the tests no longer ask for one. The rename is a move, not a delete.

## 3. Level-of-abstraction fit

The fault was in the test cleanup, and the fix stays there. The pattern copies `tests/unit/desktop-locked-proof-fixes.test.ts` on main.

## 4. Signal vs authority compliance

Not applicable. Tests only.

## 5. Interactions

`fs.renameSync` needs `dist/native` and `os.tmpdir()` on the same volume, as the precedent test already assumes. A checkout on a separate disk would get EXDEV in cleanup.

## 6. Rollback

Revert the commit. Nothing persists.

## Second-pass review

**Reviewer:** Scaling the Test Line (CONCUR, message 6346c3be, 22:19 8 Dec, harm-only, one round). It checked that cleanup moves only the exact helper files each test recorded into a fresh temp folder before removing it.
