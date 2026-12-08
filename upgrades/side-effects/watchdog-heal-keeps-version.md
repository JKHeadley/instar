# Side-Effects Review — a missing install is restored at its recorded version, never at whatever is newest

**Version / slug:** `watchdog-heal-keeps-version`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `Claude Opus 5.5 fresh-context reviewer subagent (rounds 1-5 below; round 6 for the lint baseline and class-closure declaration)`

## Summary of the change

- A new standalone helper, `src/templates/scripts/instar-shadow-restore.mjs`, uses Node's standard library only. When the shadow install's entry point is missing, it restores the recorded version and never chooses one.
- **Where it reads the recorded version**, in order:
  1. the installed `package.json`;
  2. `shadow-install/package-lock.json`;
  3. `state/last-migrated-version.json`.
- **How it restores:**
  - from a sibling `shadow-install.previous` or `shadow-install.held-previous-*` holding exactly that version. It copies the folder and never moves it, so a copy under custody is left as it was;
  - or, for a plain release only, with `npm install instar@<exact> --save-exact --ignore-scripts` into a fresh folder, then reads the version back before swapping it in.
- **Otherwise it refuses** (exit 3) and changes nothing. A broken folder is moved aside as `shadow-install.broken-<stamp>` and never deleted.
- **`installBootWrapper` (`src/commands/setup.ts`)** writes the helper to `.instar/instar-shadow-restore.mjs` on every call: setup, every update and every migration. It writes it even when the recovery bootstrap keeps the wrappers as they are. The helper is not part of that binding.
- **Four callers now go through the helper:**
  - **Fleet watchdog**, heal 1 (`src/templates/scripts/instar-watchdog.sh`). It logs `HEAL-OK`, `HEAL-REFUSED` or `HEAL-FAIL`; a refusal counts toward the existing escalation.
  - **Boot wrapper, shell and Node forms.** Each keeps its 5-minute debounce and exits 1 on a refusal.
  - **Lifeline preflight** (`ServerSupervisor`).
- **What is removed:** every `"latest"` manifest, the bare `npm install`, and the unversioned `npm install instar`.

Why: each of these paths reinstalled a missing install at a version nobody chose. The watchdog and boot wrapper wrote `{"instar":"latest"}` when the manifest was gone. The supervisor always installed the newest release. A missing folder could therefore change the running version past the update path's validation, the host policy refusal and the custody hold. SBU recorded the hazard (ffb74b69, `WATCHDOG-FENCE-PROOF.md`), and the Chief put it into the CMT-3107 family (f2801b62).

## Decision-point inventory

- **Whether to restore:** unchanged. The entry point is missing, and the callers' existing debounce and counters apply.
- **What to restore:** new. The recorded version only, from a matching local copy, or else the registry for a plain release, or else nothing.

## 1. Over-block

- **A development or prerelease build with no matching local copy:** today the bare install failed on a vanished `file:` tarball, or installed `latest`. Now it is refused, and the agent stays down until a person or the update path restores it. That is the intended trade: down and reported, rather than up on an unchosen version.
- **No recorded version at all:** this needs the installed `package.json`, the lock and `last-migrated-version.json` all to be unreadable. It is refused where it used to install `latest`.
- **No npm found for a plain release:** refused, as before. The earlier paths also failed without npm.

## 2. Under-block

- **`last-migrated-version.json` lags a crashed update:** if an update installed but crashed before its migrations ran, and then the whole shadow folder vanished, the helper restores the previous version. That version did run on this machine, so the helper still never invents one.
- **The boot wrapper's earlier step is unchanged:** when the whole folder is gone, it renames `shadow-install.previous` back after an interrupted update. That copy is the version that was running.

## 3. Level-of-abstraction fit

One helper holds the rule, and four callers act only on its exit code. It lives outside the shadow install, beside the boot wrappers, because it must run when that install is gone. The update path (`UpdateChecker.applyUpdate`) remains the only place that chooses versions.

## 4. Signal vs authority compliance

The helper restores state that already existed, or refuses. It never widens what runs.

## 4b. Judgment-point check

No judgment: the rule is deterministic.

## 5. Interactions

- **Custody (`docs/specs/rollback-keeps-previous.md`):** previous copies are only read and copied, never moved. The `.restore-<pid>` staging folder and the `.broken-<stamp>` folder are new siblings. The custody record, if any, is not touched.
- **Disk:** a local restore copies one install (about 100–300 MB). A `.broken-` folder is kept per successful restore until someone removes it, and the disk steward sees it as an ordinary folder. A failed attempt removes its own staging folder.
- **Concurrency:** an exclusive `shadow-install.restore.lock` (a lock older than 15 minutes is taken over), plus a re-check of the entry point just before the swap.
- **Lifeline thread:** the preflight passes `--local-only` with a 2-minute limit; registry restores happen only in the boot wrapper (10-minute limit) and the watchdog.
- **Existing agents:** `migrateShadowRestoreHelper` writes the helper on every update. The darwin boot-wrapper sniff now requires the helper marker, and `migrateBootWrapperRestoreHelper` does the same off darwin, so older wrappers regenerate once on every platform. Recovery-enrolled agents keep their bound wrappers until their owned bootstrap update.
- **Several agents on one machine:** the watchdog uses each agent's own helper and state folder.
- **The watchdog runs under `set -euo pipefail`:** the helper's exit code is captured with `|| restore_rc=$?`, so a refusal does not end the watchdog's pass over the other agents.

## 6. External surfaces

- No route, no config key, no outbound call except the registry install, which already existed and is now exact.
- A new file per agent, `.instar/instar-shadow-restore.mjs`.

## 6b–6c. Operator surface and delight

No screen changes. A refusal reaches a person through the watchdog's existing escalation ("<agent> is offline"), unchanged.

- Screenshots: no visible change.

## 7. Multi-machine posture

**Machine-local by design.** Each machine restores its own install from its own record and copies.

## 8. Rollback cost

Revert the commit. The leftover helper file is inert, because nothing calls it once the callers are reverted.

## Conclusion

A missing install can no longer become a version change that nobody chose. It is restored as it was, or the agent stays down and a person is told.

## Second-pass review (if required)

**Round 1: independent reviewer subagent, 8 Dec 07:52 PT. CONCERN.** It found three highs and four mediums; all are fixed:
1. **High. A path with a space made the helper do nothing and exit 0, and the watchdog logged HEAL-OK.**
   - Cause: it compared against `URL.pathname`, which is percent-encoded.
   - Fixed: `fileURLToPath`, plus the watchdog logs HEAL-OK only when the entry point exists.
2. **High. Existing agents would never get the change.**
   - Cause: the old wrappers passed the migration sniff, and the helper was only written with new wrappers.
   - Fixed: a new sniff marker `instar-shadow-restore.mjs`, a migration that writes the helper on every update, and the PATH env kept in the wrappers, so the earlier marker still holds.
3. **High. `PostUpdateMigrator-bootWrapperAbiCheck.test.ts` pinned the PATH env that had been removed.**
   - Fixed: the env is kept, and the test learns the new marker, with a regeneration case for a pre-helper wrapper.
4. **Medium. A registry restore left better-sqlite3 without a binary.**
   - Fixed: `npm rebuild better-sqlite3`, as the update path does.
5. **Medium. Failed runs left staging folders behind.**
   - Fixed: a per-run `mkdtemp` staging folder, removed on failure. A test runs the failure twice and finds none left.
6. **Medium. Concurrent restores could move each other's result aside.**
   - Fixed: the exclusive lock, with a stale takeover, and the re-check before the swap.
7. **Medium. The lifeline preflight could block for six minutes.**
   - Fixed: `--local-only` with a 2-minute limit.

Its lows are now recorded in the spec's Known limits, along with the remaining ones: the dead npm env mapping in the supervisor was removed, the npm error tail skips npm's log-pointer line and has a 16 MB buffer, the output line uses a synchronous write before exit, and the watchdog's header comment was corrected.

**Round 2 (a fresh reviewer, 8 Dec 08:03 PT): CONCERN.** It found two mediums and six lows; all are fixed.
1. **Medium: a run killed by its caller's timeout left its lock and staging folder behind.**
   - The helper now has one 6-minute run budget, split between the install and the rebuild, and every caller's limit is longer: boot wrapper 10 minutes, lifeline 2 minutes for a local copy only.
   - A lock whose process is gone is taken over at once.
   - Once it holds the lock, the helper removes `shadow-install.restore-XXXXXX` staging folders older than 15 minutes. Only a lock holder ever creates them.
2. **Medium: Linux agents never received the new wrappers.**
   - New `migrateBootWrapperRestoreHelper` runs off darwin and regenerates wrappers that do not name the helper, once, through the same owned-recovery branch.
   - Added a test for the Linux path.
3. **Low: the stale-lock takeover could let two runs hold the lock.** The takeover now renames the stale lock, so only one rename wins, and the helper releases a lock only if it still holds that lock's content.
4. **Low: a lock vanishing mid-check made the run refuse.** It now retries.
5. **Low: a restored install had mode 0700.** It is now set to 0755.
6. **Low: a failed second rename lost the broken folder's record.** The helper now moves the broken folder back into place.
7. **Low: a doc comment had ended up above the wrong migration method.** The method was moved.
8. **Low (kept): the watchdog rebuilds with its own node.** This is unchanged from before, and the boot wrapper's ABI check covers drift.

**Round 3 (same reviewer, 08:08 PT): CONCERN.** It found one medium and three lows.
1. **Medium: two restores could still both take over a dead run's lock.** Reproduced in 5 of 30 trials with 8 racers.
   - Fixed: staleness is judged on one read of the lock's content. After renaming the lock aside, the helper takes over only if the moved content is that same snapshot; otherwise it puts the lock back and yields.
   - The lock is now created by linking a fully written temp file, so it is never empty. That also fixes the low about empty locks.
   - New test: six racers on a dead-pid lock produce exactly one install.
2. **Low: the killed-run test's pid could in theory be reused.** It now uses pid 99999999, above every pid limit.
3. **Low, accepted:** a staging folder is judged by its top-level mtime, so an orphaned npm still writing after 15 minutes can have its folder swept from under it. That is harmless: the writes fail, and that folder is never swapped in.
4. **Residual:** a three-way race can still leave two holders. It needs a third run to create a lock in the instant between a mistaken move-aside and the put-back. Both holders restore the same recorded version, and nothing is deleted.

**Round 4 (same reviewer, 08:14 PT): CONCUR.** Stress results, counting trials with more than one install: 0 of 40 with 3 racers, 0 of 60 with 6, 1 of 40 with 8, 1–2 of 40 with 12. In no case did a run exit 1 or leave files behind. Its lows:
1. **A takeover on the last loop pass did not create the lock.** Fixed: the loop now ends after a create attempt, never after a takeover.
2. **On a volume without hard links, every restore refused with the wrong reason.** Fixed: on EPERM, ENOTSUP, ENOSYS or EOPNOTSUPP the helper falls back to an exclusive create.
3. **Kept:** a run killed at exactly the wrong instant can leave a tiny `restore.lock.tmp-<pid>` or `restore.lock.stale-<pid>` file. These never block a later run.

**Round 5 (same reviewer, 08:15 PT): CONCUR** on the round-4 delta; a fresh six-racer run had one install in each of 15 trials. Residual lows, carried and not fixed here:
- Any unexpected lock error refuses with "another restore is running". That is safe, but it names the wrong cause; for example, an unwritable state folder gives this message.
- On a volume without hard links, a mistaken move-aside cannot be put back by a link. Under a race there, two holders are possible. Both restore the same recorded version, and nothing is deleted.

**Round 6 (a fresh Claude Opus 5.5 reviewer subagent, 8 Dec): the lint baseline and the class-closure declaration.** The hook lint found the changed watchdog's pinned sha out of date and the new helper undeclared. `scripts/blocking-decision-surfaces-baseline.json` now re-declares `instar-watchdog.sh` at its new sha and adds `instar-shadow-restore.mjs` as non-blocking; the helper's bytes are unchanged. **CONCUR**, no high or medium findings. It checked both shas against the staged bytes, confirmed neither script gates a user, session, tool or message, and confirmed that `lint-blocking-decisions-declared.mjs` passes. Its three lows were wording only (which call site lacks the brake, the per-pass wall-time bound, and "flagged"), and all three are applied above and in the declaration below.

`shadow-install.broken-<stamp>` folders still accumulate, one per successful restore. Nothing sweeps them, by design: they are kept for a person to inspect.

## Evidence pointers

- `tests/unit/shadow-restore-helper.test.ts` runs the real helper against fixture state folders with a recording npm stub. It covers:
  - a present entry point (nothing done);
  - a plain release from the lock (an exact registry install, swapped in, with the broken folder kept);
  - a partial install;
  - a development build with a matching `.previous` (copied, and the original left byte for byte);
  - a `held-previous` match;
  - a development build with no copy (refused, no npm call, nothing changed);
  - a whole folder vanished (restored from `last-migrated-version.json`);
  - no record (refused);
  - npm installing the wrong version (failed, nothing swapped in);
  - `--dry-run`;
  - a non-version string.
- `tests/integration/watchdog-heal-keeps-version.test.ts` runs the real watchdog `try_self_heal` against a fixture project. It covers a refusal (`HEAL-REFUSED`, no npm call), an exact restore (`HEAL-OK`), and a missing helper.
- `tests/unit/lifeline-shadow-install-self-heal.test.ts`: both wrappers and the watchdog call the helper, and none contains `"latest"` or an unversioned or bare install. `installBootWrapper` writes the shipped helper.

## Class-Closure Declaration (display-only mirror)

`unbounded-self-action`, closure **gap**, tracked as **ACT-2733** (due 2026-12-10 02:00Z).
- The helper itself is not a loop: it acts only when a caller has already decided the install is missing.
- The watchdog's Heal 1 is self-triggered, though. Before this change the same heal ran a bare npm install of `latest` from the same three call sites, so this change narrows an existing loop and adds none.
- Bounds today:
  - one restore per pass per agent, holding the pass for at most the helper's 6-minute run budget (the old install had no limit);
  - a single-flight lock;
  - a refusal (exit 3) changes nothing.
  - The crash-loop and bind-fail call sites are already throttled by `should_attempt_heal`, and a failed heal there escalates to a peer.
- What is missing: a settling brake on the third call site, the not-loaded path, which calls `try_self_heal` on every pass. A restore that keeps failing there is retried with no back-off. The controller is also not registered in `src/testing/selfActionRegistry.ts`.
- ACT-2733 closes it: register the controller with a steady-state bound and a back-off after repeated HEAL-FAIL, then switch the closure to guard.
