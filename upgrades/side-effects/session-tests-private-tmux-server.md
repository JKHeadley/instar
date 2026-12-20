# Side-Effects Review — Two Session Tests Get Their Own Persistent Tmux Server

**Version / slug:** session-tests-private-tmux-server
**Date:** 2026-12-19
**Author:** Echo, Small Failures (Chief of Staff f52422e4, option (a) of Small Failures' 23accc61 answer)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** no-behaviour-change — test only: tests/integration/session-lifecycle.test.ts and tests/e2e/session-management-e2e.test.ts each start their own tmux server with exit-empty off, as production keeps it, so it cannot exit between cases; no shipped file changes

## Summary of the change

Cause, read from the code:
- In production, SessionManager runs ensureCleanTmuxServer (src/core/tmuxCleanServer.ts) before every new-session. It leaves the server at exit-empty off, so the server cannot exit when its last session ends.
- tests/vitest-setup.ts:24 replaces that check with a no-op for every test file, so in tests new-session starts the server itself with tmux's default, exit-empty on.
- session-lifecycle ends each case's sessions in afterEach, and its mock claude exits by itself. When the last session ended, the server exited, and the next case's new-session could reach it while it was still exiting: "Failed to create tmux session: ... server exited unexpectedly".
- Seen 5 times in main checks since 12 Dec, each passing alone: session-lifecycle 4 times, session-management-e2e once (Scaling's isolation list, 80313ce7).

The change:
1. **tests/helpers/privateTmuxServer.ts (new).** startPrivateTmuxServer(tmuxPath, operation):
   - makes a folder inside the runner's TMUX_TMPDIR (else the OS temp folder), so Local Verify's leftover reaper still finds it;
   - refuses a socket path over the 103-byte limit;
   - sets TMUX_TMPDIR to it and removes TMUX;
   - runs `start-server ; set-option -g exit-empty off`, as production does, and reads exit-empty back. Anything but off throws after cleaning up.
   stop() runs kill-server with -S on this socket only, then, in a finally, restores TMUX_TMPDIR and TMUX and removes the folder through SafeFsExecutor. If kill-server fails, the server counts as gone only when its socket file is missing (lstat ENOENT); otherwise, a hung server included, the folder is kept for Local Verify's leftover reaper and stop() throws, so a server that may still run is reported, never taken for gone. A failed start runs the same stop and, if that also fails, throws both errors.
2. **The two test files** call it in beforeAll and stop() in afterAll. session-lifecycle's afterAll runs its own cleanup inside try, with stop() in finally, and tolerates a beforeAll that failed before sm or project was set. SessionManager's tmux calls pass no environment of their own, so they inherit TMUX_TMPDIR, and so does cleanupTmuxSessions.

No test is deleted, skipped or relaxed. No timeout changes. No src or shared setup file changes.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

Per file, where the real sessions are started. The shared setup is left alone, because restoring the real check there would change every file's tmux behaviour.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- Other files in the same lane keep using the lane's default server, unchanged.
- tests/vitest-setup.ts keeps the clean-server check a no-op; these files do not touch it.
- The helper's three tmux calls each have a 10 s limit and SIGKILL. A failure there throws in beforeAll, so the file fails loudly instead of running on the shared server.

## 6. External surfaces

None. Test-only.

## 7. Multi-machine posture (Cross-Machine Coherence)

Test-only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** isolation-passed main-check failures since 12 Dec, kill-server in tests, tests/helpers.
- **Found:** five failures in these two files; shortTmuxSocket.ts and fixtureEngineClis.ts give other files private sockets.
- **Differs:** first fix that keeps the server up between cases.
