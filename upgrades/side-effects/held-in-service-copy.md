# Side-Effects Review — every machine keeps a verified copy of the build it runs

**Version / slug:** `held-in-service-copy`
**Date:** `2026-12-14`
**Author:** `echo (Version Compatibility)`
**Second-pass reviewer:** `Identity and Security Levels (code read of the two safety conditions)`
**Change class:** correction — corrects: observed: on 14 Dec 2026 the restore helper added in pull request 4428 read held-previous copies that no code created — surface: a machine that loses its install folder on a development build cannot restore it

## Summary of the change

A new module, `src/core/HeldInServiceCopy.ts`, runs a pass about 16 minutes after the server starts and every six hours after that. The costly copy is bounded to three attempts per build identity, recorded before copying, so neither failures nor restarts can repeat it without limit (see the Class-Closure Declaration). When the running build is fully in service and has been healthy for 15 minutes, and nothing is in flight, it clones the live `shadow-install` into a private staging folder, writes an owner marker into it, verifies it file by file, and publishes it with a single rename to `shadow-install.held-previous-live-<version>`. That is the name the restore helper already reads. It then retires the older copy this module made and recorded, never a hand-made one. A new `src/core/shadowSwapLock.ts` gives the three UpdateChecker sites that switch the live install (promotion, rollback swap, interrupted-promotion restore) a create-by-link lock and a random generation token, written inside the lock before each switch. The pass publishes and retires only inside that lock, with the generation and the live identity unchanged. Other new files: the route `GET /updates/held-copy` (`src/server/heldCopyRoutes.ts`) and the wiring module `src/core/heldInServiceCopyWiring.ts`. Edited files: `UpdateChecker.ts` (three wraps), `routes.ts`, `AgentServer.ts` and `server.ts` (one call and one option). Spec: `docs/specs/held-in-service-copy.md`.

## Decision-point inventory

- The pass's own "may I copy / publish / retire" decisions, which act only on folders it made and recorded: **add**.
- UpdateChecker's switch steps now wait up to 5 s for the swap lock and throw `ShadowSwapBusyError` if it stays held, or `ShadowSwapUnsafeError` if the lock path is not a readable regular file: **modify**. The throw happens before any rename, so the update fails like any other promotion failure.
- No gate on messages, sessions, merges or user actions.

---

## 1. Over-block

The pass skips, and copies nothing, when:
- the server's version, the install record and the live package disagree;
- the server has been up less than 15 minutes;
- a `pending-*` or `restore-*` folder exists;
- the restore lock or the swap lock is held;
- free space is below twice the install size plus 5 GiB.

Each skip only delays the copy to the next six-hourly pass, with the reason on the route. An update that meets the swap lock waits at most 5 s. The pass holds that lock only for a synchronous check of two file digests and one rename, which takes milliseconds, so a real update is not expected to see it busy. If one does, it fails before renaming anything and the next update attempt proceeds. A lock path that is not a regular file, or cannot be read, makes updates fail closed until a person removes it (Identity 46e146f9: fail closed on invalid or unreadable locks). No instar writer creates such a path. A corrupt generation file never blocks an update, because a swap writes a fresh token without reading the old one.

## 2. Under-block

- **A build whose copies keep failing goes without a held copy.** After 3 attempts on one build identity, the pass stops trying until the next install. This is the price of the self-action bound; the route shows `attempts-used-for-build`.
- **The boot wrapper's rename is not guarded.** `src/commands/setup.ts` can rename `.previous` to `shadow-install` at boot. It runs before the server, so no pass is running then, and a later pass reads the generation fresh. Stated in the spec.
- **An empty directory at the final name.** Something outside instar could create an empty directory at the exact final name between the pass's `lstat` and its `rename`. The rename then replaces it, and nothing detects that. The only loss is an empty directory. Stated in the spec.
- **No spare after a late rollback.** A rollback that happens after retirement leaves no spare of the rolled-back build until the next pass. Accepted, and stated in the spec.

## 3. Level-of-abstraction fit

The copy belongs with the server, which alone knows that a promotion completed and stayed healthy. The restore helper stays unchanged and keeps reading the prefix. The swap lock sits at the three rename sites themselves, not in a wrapper above UpdateChecker, so no other caller can switch the install around it.

## 4. Signal vs authority compliance

The only authority added is over the module's own folders. Removal requires all of these:
- a record entry;
- the exact rebuilt name;
- a real directory directly in `stateDir`;
- the recorded device and inode;
- the owner marker's nonce;
- the package digest;
- inside the swap lock, an unchanged generation and an unchanged live identity.

The moved folder is validated again before it is removed. Any doubt preserves the folder. The update lock is mutual exclusion, not a judgment.

## 4b. Judgment-point check

No competing-signals decision point is added. The thresholds (15 minutes of settle time, a 10-minute budget, a 5 GiB floor) are fixed safety floors on a mechanical copy.

## 5. Interactions

- **Restore helper.** The pass holds the helper's own lock with the helper's protocol, so the two never overlap. The helper reads the new folders as candidates, which is the intended effect.
- **Disk Steward prune.** It matches only `shadow-install.pending-<uuid>`, so it never touches held, staging or retiring folders.
- **UpdateChecker.** Each switch now also writes `state/shadow-install-generation` (atomic temp file then rename) and creates and removes `shadow-install.swap.lock`. Existing tests that spy on `fs.renameSync` still see their renames. The extra generation-file rename does not match the paths they filter on.
- **Hand copies.** The Mini's 07:54 hand copy is never removed (Chief 140a6989). It counts as held when it verifies.

## 6. External surfaces

- **New route.** `GET /updates/held-copy` is bearer-authenticated, returns 503 when off, and keeps digests private.
- **New files under `.instar/`:**
  - `state/held-in-service-copy.json`;
  - `state/shadow-install-generation`;
  - `logs/held-in-service-copy.jsonl`;
  - `shadow-install.swap.lock`, which exists only briefly;
  - the held copy itself.
- **Disk.** One install-sized copy per machine. On APFS it is a clone, so it shares blocks until the live install changes. SBU's Mini clone used about 13 MB of new blocks.

## 6b. Operator-surface quality

Not applicable: no dashboard file is touched.

## 6c. Delight the user

Not applicable: no screen a person sees is touched.

## 7. Multi-machine posture

Machine-local by design. Each machine copies its own in-service build, because that machine's restore helper reads only its own sibling folders. Nothing is replicated, and the route reports this machine only.

**Status surfaces:** the new `GET /updates/held-copy` reports this machine only, and says so by its scope. There is no pooled form.

## 8. Rollback cost

- **To turn it off:** set `monitoring.heldInServiceCopy.enabled: false`, which is read live at the next pass, or revert the commit.
- **What a revert leaves:** copies already made stay on disk. They are harmless, and the restore helper keeps reading them. They are removed only by hand with the Chief's word.
- **The swap lock and generation file:** both are inert without the code that reads them.
- **No data migration** is needed.

## Class-Closure Declaration

`unbounded-self-action`: closure `guard`, enforcement `ratchet`, citation `tests/unit/self-action-convergence.test.ts`. The costly self-triggered action is the whole-install copy. It is registered as `held-in-service-copy-attempt` in `src/testing/selfActionRegistry.ts`. Its model calls the production decision (`heldCopyAttemptDue` / `heldCopyAttemptSpent`) with the record kept in durable state, as the pass keeps it on disk before copying. Under a copy that always fails late, with a pass offered every hour (a restart every hour), it settles at 3 attempts for the build. That count is horizon-independent and holds across reconstruction at any tick. Removing the budget check makes all eight of the ratchet's cases for this entry fail. A new build or a re-install gets a fresh budget. Cheap checks never spend one.

## Seen before

- **Searched:** src/ for any code that creates a held-previous copy; git history of src/templates/scripts/instar-shadow-restore.mjs.
- **Found:** pull request 4428 (8 Dec 2026) added the restore helper that reads held-previous copies, and pull requests 4702 and 4707 (14 Dec 2026) fixed it; no code created the copies. Pull request 4435 (8 Dec 2026) keeps the copy of the build before the current one.
- **Differs:** this change creates and verifies the held copy of the build in service, bounded to three recorded attempts per build identity.

## Second-pass review

**Reviewer:** Identity and Security Levels, non-author static reads on 14 Dec: the revision-1 design was concurred with two safety conditions (swap serialization, a nonce bound to the directory); the code then got three holds, each answered with code and tests (lock recovery and bounded waits, a killed pass's restore lock, interrupted retirement under the full ownership test, then non-blocking no-follow bounded reads with FIFO cases in a timed subprocess); CONCUR for the screen at 09:05 PT, with one efficiency note (size the synchronous read buffer to the file), applied before the screen. The full suite is Turns' screen.
