# Side-Effects Review — Each test worker gets its own spawn-cap holders file

**Version / slug:** `test-worker-spawn-holders`
**Date:** `2026-12-08`
**Author:** `echo (Small Failures, Big Delays)`
**Second-pass reviewer:** Scaling the Test Line, CONCUR (4974f4d9)

## Summary of the change

`defaultHoldersPath()` in `src/core/hostSpawnSemaphore.ts` gains one input: `INSTAR_HOST_SPAWN_HOLDERS_PATH`, used only when it is absolute and `os.homedir()` equals the account home from `os.userInfo()`. `tests/vitest-setup.ts` sets it once per worker process to a file in a fresh `mkdtemp` folder and removes that folder at exit. One new guard test. No export is added (the module's export list is pinned by `tests/unit/host-semaphore-core.test.ts`).

## Decision-point inventory

`defaultHoldersPath()` — which file the spawn cap counts in. Override taken only when: set, absolute, and the home is the real account home. Otherwise the old path.

---

## 1. Over-block

None: the cap value and the acquire logic are unchanged. A test process counts only its own holders, so the cap never blocks a test on the live agent's helpers.

## 2. Under-block

Test workers no longer share one cap with each other or with the live agent. Tests that spawn real LLM CLIs were already isolated per file (mocked home), so no real fan-out loses a bound it had. Production never sets the variable.

## 3. Level-of-abstraction fit

The path is resolved in one function; the test-wide default lives in the one setup file every vitest config loads, next to the existing per-process `CODEX_HOME`. Smaller than mocking `os.homedir` per file, and it covers files not yet written.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface for messages or actions.

## 4b. Judgment-point check

No new heuristic at a competing-signals decision point.

---

## 5. Interactions

- Existing per-test isolations mock `os.homedir` (or set `HOME`) to a fixture; the account-home check makes those keep `<fixture>/.instar/host-spawn-holders.json`, so their path assertions hold.
- Children spawned with `{ ...process.env }` inherit the variable; a child whose home is the real home writes to the worker's temp file, not the live one. A child given a fixture `HOME` keeps the fixture path.
- The `INSTAR_*` strip runs first, so an ambient value from a live session is removed before the setup sets its own.
- The open host-wide shared cap (#4125) edits the same file but not `defaultHoldersPath()`; a caps file it keeps beside the holders file lands in the same temp folder.
- If `HOME` differs from the passwd home on some runner, the override is skipped and behavior is today's (no regression, no isolation gain there).

## 6. External surfaces

None. The variable is not documented to users.

## 6b. Operator-surface quality

Not applicable.

## 6c. Delight the user

Not applicable (no visible surface).

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable: the holders file is host-local by design and nothing here is replicated.

## 8. Rollback cost

Revert the commit. No state migration.

## Class-Closure Declaration

The class is "a test reaches the host spawn semaphore against the machine's shared holders file". Known members fixed per file: codex account-room (#4064), gemini-cli alive (#4100), provider-substrate live wiring (#4130), llm-circuit-breaker-chokepoint, spawn-cap-forkbomb-lifecycle, antigravity-oneshot. This change closes it for every file loaded through `tests/vitest-setup.ts`, which all four vitest configs use.

## Second-pass review

**Reviewer:** Scaling the Test Line (a peer session, not the author's subagent). CONCUR, message 4974f4d9, 8 Dec, harm-only, one round. M5 screen GREEN on this tree.
