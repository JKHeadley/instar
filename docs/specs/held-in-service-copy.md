---
title: "Every machine keeps a verified copy of the build it runs, kept current by the machine itself"
date: 2026-12-14
author: echo (Version Compatibility; row assigned by the Chief of Staff, message e9710892)
review-convergence: 2026-12-14T17:05:00Z
approved: true
approved-by: echo (Version Compatibility), on Identity and Security Levels' non-author reads (revision-1 design concurrence with two conditions, then three code HOLDs answered, then CONCUR 14 Dec 09:05 PT); the row was assigned by the Chief of Staff (e9710892); no constitution or protected-list path is touched
eli16-overview: held-in-service-copy.eli16.md
parent-principle: Structure beats Willpower
---

# Every machine keeps a verified copy of the build it runs

## The problem

Each agent runs from one installed copy of instar, `.instar/shadow-install`. When that copy's entry point goes missing, the boot-restore helper (`src/templates/scripts/instar-shadow-restore.mjs`, `docs/specs/watchdog-heal-keeps-version.md`, fixed in #4428) restores it at its recorded version, from a sibling local copy first and from the registry second. A development build is not on the registry, so for the builds the pool actually runs the local copy is the only way back.

Today no machine holds a copy of the build it is running:

- An update promotes its candidate and moves the replaced build to `shadow-install.previous` (`UpdateChecker.promoteCandidate`). That copy is the build BEFORE the one in service: the right rollback target, the wrong restore source.
- Nothing ever copies the build now in service.

On 14 Dec 2026 SBU made the first such copy on the Mini by hand (07:54 PT, `shadow-install.held-previous-live-<full version>`, conditions from Identity d426d2ef / 6cf71f24). This spec makes the machine do it itself, after every healthy promotion.

## What changes

A new module, `src/core/HeldInServiceCopy.ts`, run by the server on a timer. On each pass it decides whether the machine already holds a verified copy of the build in service; if not, and only when it is safe, it makes one; after the new copy verifies, it removes the older copy it made itself.

### When a pass may copy (all must hold; otherwise the pass records why and does nothing)

1. **The promotion is complete and in service.** Three readings name the same version:
   - the version the running server process started with (`ProcessIntegrity.runningVersion`);
   - the version in `shadow-install/node_modules/instar/package.json`;
   - `state/last-migrated-version.json`.
2. **It is healthy.** The server has been up on that version for the settle window (15 minutes) without restarting. A build that does not stay up never reaches this point; the supervisor's crash rollback acts first.
3. **No promotion or restore is in flight.**
   - There is no `shadow-install.pending-*` folder and no `shadow-install.restore-*` folder.
   - The pass takes the restore helper's own lock (`shadow-install.restore.lock`, below). If the lock is busy, the pass skips.
4. **There is room.** Free space on the volume is at least twice the live install's logical size plus the Disk Steward's warning floor. On APFS the clone uses almost no new blocks (13 MB on the Mini), but the check uses the full size, so a non-clone filesystem is safe too.
5. **It is not already held.** "Held" is decided by verifying the actual folder on disk against the live install, the same verification a new copy gets (below), never by the record alone. A verified hand-made copy of this version also counts as held. The pass then makes nothing and reports the copy as `held (not product-made)`.

### Serialized with restores and installs

- **The restore lock.** The pass holds `shadow-install.restore.lock` from before the copy until after any retirement. It uses the helper's protocol: create-if-absent by linking a written temp file, content `<pid> <time>`, and it releases only a lock whose content is its own. A lock left by a killed pass is recovered by the pass itself, because the helper takes the lock only when the live entry point is missing. The recovery follows the helper's rule exactly: a dead holder's lock, or one older than 15 minutes, is taken over only inside the shared `shadow-install.restore.lock.takeover` gate, and only if what was moved aside is the snapshot that was judged. A live holder younger than 15 minutes is never touched. A lock path that is not a regular file, or cannot be read, stops the pass (`restore-lock-unsafe`) with nothing changed. The helper therefore never restores while a copy is being made or retired, and a pass never runs during a restore. A pass is bounded to 10 minutes and abandons its work past that, well inside the helper's 15-minute stale-lock window, so a live pass is never judged stale.
- **The swap lock and the swap generation (Identity 0b866e0a, condition 1).** Every rename that changes which folder is `shadow-install` takes `shadow-install.swap.lock`, confirms it still holds it, writes a new random token to `state/shadow-install-generation`, confirms again, and only then renames (`src/core/shadowSwapLock.ts`, `guardedSwap`). The writers are UpdateChecker's promotion, its rollback swap and its interrupted-promotion restore. The pass reads the generation BEFORE it reads anything from the live install. Its publish step and each retirement move run inside the same swap lock, so neither can interleave with a switch. Inside the lock, synchronously and immediately before the rename, the pass checks:
  - it still holds the swap lock;
  - the restore lock still holds its own content, and the 10-minute budget is not spent;
  - the generation is unchanged, so a switch away and back to the same folder (same inode) is still caught;
  - the live folder's device and inode, and the package.json and cli.js digests, are unchanged;
  - no `pending-*` or `restore-*` folder exists.
  A switch or a different build makes the pass stop and publish nothing. At retirement it makes the pass retire nothing this time. The lock is a create-by-link file holding `<pid> <time> <random>`, and it uses the same lock routine as the restore lock (`acquireFileLock`):
  - Every retry passes the deadline check. A waiter gives up after at most 5 seconds; the pass then skips (`swap-lock-busy`) and an update throws before renaming anything.
  - A known live holder is never evicted, whatever its age. A dead holder's lock is taken over at once. A lock whose pid cannot be read (for example an empty one whose writer is still writing) is taken over only after 2 minutes.
  - Takeover is serialized through `shadow-install.swap.lock.takeover`, a directory gate left by a killed contender is cleared after 60 seconds, and a lock that changed between the judgment and the move is put back.
  - A lock path that is not a regular file, or cannot be read, fails closed (`ShadowSwapUnsafeError`): the pass skips and an update fails, both with nothing changed, until a person removes it.
  - A missing generation file is the initial generation. An unreadable or corrupt one is unsafe for a reader: the pass skips (`swap-generation-unsafe`). A swap never reads the old token, so a corrupt file never blocks an update; the swap writes a fresh token over it. The lock and the budget are checked again after every await and before every change on disk.
- **Limit: the boot wrapper.** The generated boot wrapper (`src/commands/setup.ts`) can rename `shadow-install.previous` back to `shadow-install` when `shadow-install` is missing at boot. That runs before the server starts, so no pass is running, and it is not guarded. A pass that starts later reads the generation and the live identity fresh, so the unguarded boot rename cannot be mixed into a copy.

### How the copy is made (SBU's 07:54 procedure, in code)

- **Off the event loop.** Every copy, walk and hash uses `fs.promises` and streams, so it runs on libuv's pool and never blocks the server's request handling.
- **Staging** is `.instar/.held-live-staging-<nonce>`, made with `mkdir` (mode 0700) from a 128-bit random nonce. It is outside the `shadow-install` prefix, so the restore helper never sees a half-made copy.
- **The owner marker (Identity 0b866e0a, condition 2).** Right after `mkdir`, the pass writes `.instar-held-copy-owner.json` (`{nonce, version}`, exclusive create) inside the staging folder. The nonce is then bound to the directory itself, not only to the record. Only after that does the record note the staging folder's device, inode and nonce (see Ownership). The marker sits at the top level and is left out of the manifest. It is never copied from the live install: a restore copies a held copy's entries into place, so the live install could carry one.
- **Copy** goes entry by entry from the live install onto the staging folder with `fs.promises.cp(…, { recursive: true, verbatimSymlinks: true, errorOnExist: true, force: false, mode: COPYFILE_FICLONE })`. That is an APFS clone where the filesystem supports it, and a plain copy otherwise. Symlinks are copied as links. The restore lock and the budget are checked after each entry.
- **Verify** the staging copy against the live install. The package.json bytes plus the version are the primary tie, because `dist/cli.js` can be byte-equal across builds (SBU, 14 Dec). The checks are:
  - the version is equal;
  - the sha256 of `node_modules/instar/package.json` is equal;
  - the sha256 of `node_modules/instar/dist/cli.js` is equal;
  - the full-tree manifest is equal: every entry's relative path, type, size and mode, and each symlink's target;
  - every symlink in the copy resolves to a path INSIDE the copy and exists (the Mini receipt's check: 16 links, 0 bad).
- **Publish without replacing anything, and its exact limit.** There is no reservation folder. The step is one `rename(staging, final)`, taken inside the swap lock after the checks above and after `lstat(final)` shows nothing there, while the pass also holds the restore lock. On macOS and Linux a directory rename onto an existing non-empty directory fails, and the pass then publishes nothing. The one case it cannot prevent is this: something outside instar creates an EMPTY directory at that exact name between the `lstat` and the `rename`. The rename then replaces that empty directory, and the read-back cannot detect it, because the folder at the final name is then our verified copy. What is lost is an empty directory, which holds no data. No instar writer creates a folder at that name, and the restore helper holds the restore lock, which the pass also holds. A death at any point leaves one of two states: an unpublished staging folder, or a fully verified published copy. It never leaves an empty final.
- **Read back** at the final name: version, both digests, the manifest and the links. Then confirm the live identity is unchanged.
- **Never** at `shadow-install.previous`. The live install is only read.
- **Names.** The final name is `shadow-install.held-previous-live-<version>`, the name SBU used. `<version>` must match the helper's `VERSION_RE` and must be read from the verified package.json, never from the record. The pass builds the name from that version only, and refuses any name holding `/`, `..` or a NUL. The restore helper already reads every `shadow-install.held-previous-*` folder (`localCopies`).

### Ownership, and what may ever be removed

- **The creation record.** `state/held-in-service-copy.json` holds an entry for each copy this module made, written at publish:
  - the basename;
  - the version;
  - the published directory's device and inode;
  - the package digest;
  - a random nonce;
  - the time it was made;
  - its logical size.
  The record is written atomically (temp file, then rename). A record that does not parse is treated as empty: nothing it named may be removed.
- **The retire test.** The module removes an older copy only when ALL of these hold, checked immediately before removal:
  - the new copy has published and read back;
  - the live identity is still the new copy's build (no rollback since);
  - the record entry parses;
  - its basename is the exact name rebuilt from its validated version;
  - `lstat` shows a real directory, not a link, directly inside `stateDir`;
  - its device and inode equal the recorded ones;
  - its owner marker's nonce equals the recorded nonce;
  - its package digest equals the recorded one;
  - inside the swap lock: the generation and the live identity are unchanged since this pass's copy began.
- **Why the inode and the marker both decide.** A hand-made copy of the same build under the same name, made after a product copy was removed by hand, has a different inode. It fails the test and is preserved, even when its files, marker included, were copied from ours. An inode can be reused by the filesystem after a removal, so the inode alone is not proof. The marker inside the folder must also carry the recorded nonce. A folder with a matching package, device and inode but a different marker is preserved. Any doubt preserves the copy and journals `retire-preserved:<reason>`.
- **How removal runs.** It is two steps:
  - First, inside the swap lock, after the retire test, one rename moves the copy out of the helper's prefix, to `.held-live-retiring-<nonce>`. The record notes this before the rename. From that instant the restore helper can never select a half-removed tree.
  - Then the moved folder is validated again where it landed: a real directory directly in `stateDir`, the recorded device and inode, the marker nonce and the package digest. Any mismatch preserves it on disk, drops it from the record and journals it.
  - Only then does the module empty it through `SafeFsExecutor.safeRmTreeSerial`, one file at a time, with an audit line for each part, so the server answers in between. The record notes `emptying` first. The owner marker goes last. Before each package the module checks again that the restore lock is still its own and that the pass is within its time; if not, it stops and leaves the record as it is.
  A death between the steps leaves a `retiring` folder, and the record still holds both the pending entry and the copy's entry (an entry is dropped only after removal). The next pass finds the copy entry by nonce, device and inode, and repeats the FULL retire test on the retiring folder: a real directory directly in `stateDir`, the device and inode, the marker nonce and the package digest. Only then does it remove the folder. When the record says `emptying`, the package file may already be gone, and the other checks decide; a package file that is there and differs still preserves the folder. With no entry to test against, or on any mismatch, it preserves the folder and names the reason. This path is separate from ordinary staging cleanup.
- **No read can block or follow a link (Identity 2a41877a).** Every file the pass or the swap lock reads goes through `src/core/boundedRead.ts`. That covers the marker, the generation, both locks, the record, the install record, and the package.json and cli.js digests, in both the synchronous and the asynchronous paths. Each read:
  - opens with `O_NOFOLLOW | O_NONBLOCK`, so a FIFO opens at once instead of blocking, and a link, dangling or not, is refused;
  - checks that the opened descriptor is a regular file within a size bound;
  - reads at most that bound, and always closes the descriptor.
  Only a genuinely missing file reads as absent. Unsafe ownership evidence (a linked, FIFO or oversized marker or package) preserves the folder. An unsafe generation skips the pass, and an unsafe lock fails closed. The manifest walk refuses any FIFO, socket or device in the install before anything is copied (`verify:special-file`).
- **Accepted limit.** A rollback that happens after a retirement leaves no spare of the rolled-back build until the next pass makes one. A rollback before retirement retires nothing (the generation check).
- **Orphan staging.** A leftover `.held-live-staging-*` is removed only when the record's pending entry names its nonce, its device and inode match, and the marker inside carries that nonce, and only while the pass holds the lock. Any other staging-like folder is foreign: it is preserved and journaled.
- **Hand-made copies are never removed.** The Mini's 07:54 copy is one. They are journaled by name and counted in the disk total. This is the Chief's rule 140a6989 ("nobody removes a held-previous-live copy without the Chief's word"). The product removing its own recorded older copy is the replacement the Chief assigned in e9710892. The result is one product-made copy per machine; a hand-made copy may sit beside it until someone with the Chief's word removes it.

### Restart and repair

At every pass, before anything else, the module reconciles the record with the disk:
- A pending entry whose staging folder still exists, still under the lock, is removed as above, and the copy starts again.
- A recorded copy that is missing, or that now fails verification or the ownership test, is dropped from the record. A missing copy is gone; one that fails is preserved on disk and journaled as `held-invalid`. Either way it no longer counts as held, so a fresh copy is made.
- An unknown occupant at the final name (any folder there that the record does not own and that does not verify) is preserved, and the pass reports the conflict in the journal and on the route, with `held: false`. It never renames over it and never removes it. For that version the machine then needs a person's decision, which is the right outcome for an unexplained folder.

### Failure

On any failure before publish, the pass removes its own staging folder (by the ownership test above) and nothing else, and writes a journal line. The live install is never written.

### Bounded attempts (the self-action convergence bound)

The pass runs on a timer, and every boot schedules a first pass about 16 minutes later, so a copy that always fails would otherwise repeat a whole-install copy forever, and more often across restarts. The costly action is therefore bounded per build:

- **Budget.** At most `HELD_COPY_ATTEMPTS.maxAttempts` (3) copy attempts per build identity, each at least `spacingMs` (6 hours) after the last. The build identity is the version, the package digest, and the live folder's device and inode.
- **Recorded before the work, in one write with the staging entry.** After the staging folder and its marker are made, the pass re-reads the record, checks that the count has not changed since the decision, and writes the spent attempt and the staging entry together in one atomic write. Nothing is copied before that write lands, so a killed or restarted process cannot copy without the attempt counted, and no read between spending and staging can replace the count. If that write cannot be made, the empty staging folder is removed and the pass stops. A restart neither resets the count nor shortens the spacing.
- **No cooldown re-arm.** A build that used its budget gets no further attempts. There is no timed retry after that. The pass and the route report `attempts-used-for-build`.
- **Recovery on evidence.** A new build, or a re-install of the same build (a new live folder), is a new identity with a fresh budget. Cheap checks never spend an attempt (not in service, settling, low disk, something in flight, already held), so a repaired disk recovers on the next pass. A published copy clears the attempts.
- **An unreadable record never resets the count.** Absent and unsafe are distinct on every read that may lead to a write: only an absent record reads as empty, and an unsafe one (unreadable, not a regular file, unparseable, or the wrong shape) stops the pass before anything is written. At the start of a pass, an unsafe record is replaced in one atomic write by a record that marks the running build as having used its budget, so the next build starts fresh. Until the build can be identified, the unsafe record is left exactly as it is. Copies the unsafe record named are no longer known as ours, so they are kept, never removed.
- **The decision is one pure function,** `heldCopyAttemptDue` with `heldCopyAttemptSpent`. Both the pass and the convergence ratchet's model call it (`held-in-service-copy-attempt` in `src/testing/selfActionRegistry.ts`, driven by `tests/unit/self-action-convergence.test.ts`).
- **Status is read-only.** `GET /updates/held-copy` reads the record and never spends or changes an attempt.

### What can be seen

- A journal at `logs/held-in-service-copy.jsonl` writes one line per pass: `made`, `held`, `held (not product-made)`, `skipped:<reason>`, `conflict`, `held-invalid`, `retire-preserved:<reason>`, `retired`, or `failed:<step>`. Each line carries the version and the size, and never a digest.
- A new route, `GET /updates/held-copy`, reports the held state, the last pass and any skip or conflict reason. It answers 200 with `held: false` and the reason when no copy exists, and 503 when the feature is off. `held` describes this server process's last pass, so it reads `false` after a restart until the first pass runs (about 16 minutes after boot). Digests stay in the private record only.

### What the restore helper still cannot do

The helper restores a development build only from a local copy. It refuses to fetch one from the registry even when a build of that version was published there (`RELEASE_RE`, instar-shadow-restore.mjs). That is exactly why this copy matters. This change does not alter the helper.

## Limits, as assigned

- **Disk.** One product-made held copy per machine. Its logical size goes in the record and the journal. The free-space check runs before every copy.
- **No copy during a promotion.** Condition 3 and the drift checks, before publish and before retirement.
- **Migration Parity.** This is server code: existing agents get it with the update that carries it. Their first healthy pass after that update makes the copy. No installed file or config changes, and no config migration: an absent `monitoring.heldInServiceCopy` means on, and the setting is read live at each pass, so `enabled: false` turns it off without a restart. The restore helper already reads the prefix.
- **All three test tiers.**
  - Unit: the module against temporary folders: each condition; verify failures; death before and after publish (a leftover staging, a published copy with no record entry); a recorded copy that is missing; a same-version hand-made replacement (preserved); foreign staging (preserved); a recorded staging folder whose marker differs (preserved); forged record paths and names (refused); a link at the final name (refused); a switch away and back during the copy, same folder and inode (nothing published); a different build swapped in (nothing published); a rollback at the retirement boundary (nothing retired); a mismatched marker with matching package and filesystem identity (preserved); a marker changed after the retiring move (preserved); the restore lock busy and the swap lock busy (skipped); links that escape the copy (refused); the swap lock's generation bump, busy wait and dead-holder takeover.
  - Integration: the route through the HTTP pipeline.
  - E2E: the server's production wiring answers 200 on the route, not 503.

## Decision points

This adds no gate on messages, sessions or merges. Its only authority is over its own folders: making a held copy, and removing an older copy it made and recorded. Every other path is read-only.

## Multi-machine posture

Machine-local by design. Each machine holds a copy of its own in-service build, because the restore helper on that machine reads only its own siblings. Nothing replicates.

## Rollback

Revert the commit, or set `monitoring.heldInServiceCopy.enabled: false`. Copies already made stay. They are harmless, the restore helper keeps reading them, and they are removed by hand with the Chief's word.

## Related work

- `docs/specs/rollback-keeps-previous.md` (#4435) keeps the copy of the build BEFORE the current one; this spec keeps the one IN service.
- The #4428 boot-restore helper (`src/templates/scripts/instar-shadow-restore.mjs`) is the reader of the copies this spec makes.

## Seen before

- **Searched:** main 3f808b20 for held-previous code, the open pull requests, local branches; `docs/specs/watchdog-heal-keeps-version.md`, `docs/specs/rollback-keeps-previous.md`; SBU's hand script `make-live-held-copy.sh`.
- **Found:**
  - #4435 (rollback keeps its local previous copy, 8 Dec), which keeps the copy BEFORE the current build;
  - #4428 (restore helper, 8 Dec), which reads `held-previous-*` folders but has nothing to read;
  - SBU's one-time hand copy on the Mini, 14 Dec 07:54.
- **Differs:** this is the first code that keeps a copy of the build IN service, and keeps it current after each update.
