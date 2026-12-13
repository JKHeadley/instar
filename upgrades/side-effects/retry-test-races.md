# Side-Effects Review — two test races that failed main's first pass

**Version / slug:** `retry-test-races`

**Change class:** correction — corrects: observed: on the 12 Dec 2026 Studio main check of 370643e4 (18:51 PT) deadlineExec.test.ts:93 failed 'grandchild must be dead' and codex-arm-self-destruct-real-tmux.test.ts:104 failed 'server exited unexpectedly', each passing alone, and the retries cost main its clean baseline — surface: those two test files

## Summary of the change

- `tests/unit/deadlineExec.test.ts`:
  - `alive()` refuses a pid that is not a positive integer. `process.kill(0, 0)` signals our own process group and always succeeds, so an empty pid file read as `Number('') = 0` looked like a live grandchild forever.
  - The process-group test gives the shell 3 s instead of 800 ms, so it has written the grandchild's pid before the limit. It also asserts that the pid is positive.
  - Cause, inferred from the code (the failing run did not record the pid value): at 800 ms, a loaded machine likely cut the shell between the `>` redirect and the `echo`. Three seconds makes the race much less likely but does not guarantee startup; if the shell still has not written the pid, the new pid > 0 assertion fails with a clear message, instead of a false 'grandchild must be dead'.
- `tests/integration/codex-arm-self-destruct-real-tmux.test.ts`: beforeAll starts one keepalive session on the file's private tmux server.
  - Cause: the previous test kills the server's last session, so the server begins to exit, and the next test's `new-session` meets a server that is shutting down.
  - afterAll's `kill-server` already removes the keepalive session.

Harm prevented: two first-pass failures on main, which together cost the clean baseline that gives back the skip.

## Decision points
- **Test-only:** src is untouched.
- **The group test still proves what it proved:** the watchdog stops the whole group. The longer limit only lets the setup finish. The test's own 30 s limit still bounds it (20 s wait plus 3 s), under both the full-run and push configs.
- **No session list asserts emptiness:** the tmux file only checks that its named sessions are present or gone, so the keepalive session changes no assertion.

## Self-action
unbounded-self-action: closed. Test-only.

## Signal vs authority
No change.

## Multi-machine posture
None: tests only.

## Rollback cost
Revert the commit.

## Seen before

Searched: grandchild must be dead | server exited unexpectedly | readPid | kill(0 (tests, this week's cars and ledger)
Found: the 12 Dec waitFor change in deadlineExec (20 s cap for a slow watchdog), which treated it as slowness; tonight's read showed the pid was 0
Differs: this fixes the empty pid and the tmux server exit, not a wait.

## Second-pass review

**Reviewer:** Identity and Security Levels, an independent session that wrote none of this change, 12 Dec 2026 19:13 PT: CONCUR on exact tree d7b8aaed.

> The positive integer guard rejects empty PID reads and the timeout and grandchild death assertions remain intact. On isolated tmux 3.8 sockets I replayed the faulty delayed kill of a missing target with and without the keepalive. The tested sibling entered view mode both times, so the keepalive preserved detection in that probe. The empty PID file is a plausible cause inferred from code; the failing run did not capture the PID value, and three seconds reduces the race without guaranteeing startup.
