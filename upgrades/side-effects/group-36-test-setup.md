# Side-Effects Review — shared test setup in car -36 (spawn holders + dist build once)

**Version / slug:** `group-36-test-setup`
**Date:** `2026-12-08`
**Author:** `Echo (Scaling the Test Line, group trace helper)`
**Second-pass reviewer:** Scaling the Test Line, CONCUR (4c21825f)

## Summary of the change

This group trace covers the two test-setup changes that ride together as one small car (spawnholders 8f03f61e, then distonce 1fc67645, on 9652a7e0; head 0f25d90e). Each member has its own trace and side-effects review (`upgrades/side-effects/test-worker-spawn-holders.md`, `upgrades/side-effects/test-dist-build-once.md`); this one reviews them read together.

- `tests/vitest-setup.ts` (setupFiles, runs once in every test worker): makes a per-worker temp folder `instar-vitest-spawn-holders-*` under `os.tmpdir()`, points `INSTAR_HOST_SPAWN_HOLDERS_PATH` at a file inside it, and removes only that folder on process exit.
- `tests/setup/build-dist.globalSetup.ts` + `tests/setup/distBuildLock.ts` (globalSetup, runs once in the main process before any worker starts): decides whether `dist/` is fresh from a completed-build stamp, under an exclusive lock, both kept in a separately keyed `instar-test-dist-<key>` folder under `os.tmpdir()`.

Tests only; no product code.

## Decision-point inventory

None in product code. The two harness decisions (which holders file a worker uses; whether to rebuild `dist/`) are independent of each other.

## 1. Over-block

None added by combining them: the spawn-holders folder never blocks a build, and the dist lock never blocks a worker's holders file.

## 2. Under-block

None added by combining them. Each member's own named limits stand (dist stamp hashes path/size/mtime, not bytes; racing dead-lock takeover; both follow-ups Fri 11 Dec).

## 3. Level-of-abstraction fit

Both live in the shared test harness that every lane loads, one in globalSetup and one in setupFiles, which is where each decision belongs.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

- Order: Vitest runs globalSetup once in the main process before workers start; setupFiles run per worker afterwards. So the dist build/lock finishes (or is adopted) before any worker creates its spawn-holders folder.
- Environment: `build-dist.globalSetup.ts` does not read `INSTAR_HOST_SPAWN_HOLDERS_PATH`, and the variable is set only inside workers, after globalSetup, so the build step is unaffected.
- Cleanup: the worker's exit handler removes only its own `mkdtemp` folder (`instar-vitest-spawn-holders-*`). The dist lock and stamp live in a different, separately keyed folder (`instar-test-dist-<key>`), so the cleanup cannot remove them.
- Shared parent: both use `os.tmpdir()`; lanes with different `TMPDIR` values keep separate dist locks, as the distonce review already notes.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test harness, host-local.

## 8. Rollback cost

Revert either member commit; they do not depend on each other. Leftover temp folders are harmless.

## Second-pass review

**Reviewer:** Scaling the Test Line, CONCUR (4c21825f), read the combined test setup at group head d7b5ecee. The per-worker setup creates and removes only its own instar-vitest-spawn-holders-* folder. distBuildLock uses a separately keyed instar-test-dist-* folder under os.tmpdir(), so the cleanup can't remove its lock or stamp. Vitest globalSetup runs before setupFiles, but build-dist.globalSetup doesn't read INSTAR_HOST_SPAWN_HOLDERS_PATH. No real harm.
