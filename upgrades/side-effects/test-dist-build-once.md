# Side-Effects Review — test lanes build the shared dist/ at most once at a time

**Version / slug:** `test-dist-build-once`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures, helper distonce)`
**Second-pass reviewer:** Scaling the Test Line, CONCUR (67457196)

## Summary of the change

`tests/setup/build-dist.globalSetup.ts` decided whether `dist/` was fresh by comparing one worker file's mtime with the newest `src` mtime, then ran `tsc` into the shared `dist/` with no lock. Lanes started side by side in one checkout could both build at once, or one could accept a half-written `dist/` and fail on import errors. New `tests/setup/distBuildLock.ts` records a stamp of the compiled sources (written only after a build finishes) and takes an exclusive lock file before deciding to build, re-checking under the lock. The globalSetup keeps its `tsc` command, chmod, early returns and registry-asset step; only the freshness decision moved. Lock and stamp live under `os.tmpdir()`, not in the checkout. Tests only; no product code.

## Decision-point inventory

None in product code. The test harness's "is dist/ fresh" decision now reads a completed-build stamp under a lock instead of one file's mtime.

## 1. Over-block

None: a second lane waits on a live lock instead of building; a holder past 20 minutes fails loudly rather than waiting forever.

## 2. Under-block

Lanes with different `TMPDIR` values do not share the lock and behave as today. A crashed builder plus two waiters seeing the same dead pid in one poll can still race a takeover (follow-up, Fri 11 Dec). The stamp hashes path, size and mtime, not bytes (follow-up, Fri 11 Dec).

## 3. Level-of-abstraction fit

One helper used by the one globalSetup every lane loads, rather than per-lane ordering.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

`tests/unit/no-in-place-test-build-ratchet.test.ts` keeps the globalSetup in its allow-list (comment updated). Local Verify and `npm run build` building `dist/` first are adopted when no build is in flight and `dist/` is newer than every source.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test harness, host-local.

## 8. Rollback cost

Revert the commit. The temp lock folder is harmless if left behind.

## Second-pass review

**Reviewer:** Scaling the Test Line (a peer session, not the author's subagent). CONCUR, message 67457196, 8 Dec, harm-only, one round. Follow-ups named by the reviewer, not harms: the stamp hashes path/size/mtime not bytes; racing dead-lock takeover (both Fri 11 Dec). M5 screen GREEN on this tree.
