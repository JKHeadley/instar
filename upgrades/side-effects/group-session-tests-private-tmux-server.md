# Side-Effects Review — Group: two session tests get their own persistent tmux server

**Version / slug:** `group-session-tests-private-tmux-server`

**Change class:** no-behaviour-change — test only: tests/integration/session-lifecycle.test.ts and tests/e2e/session-management-e2e.test.ts each start their own tmux server with exit-empty off, as production keeps it, so it cannot exit between cases; no shipped file changes

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/helpers/privateTmuxServer.ts (new): startPrivateTmuxServer points TMUX_TMPDIR at a new folder, starts the server with exit-empty off, reads it back, and stop() ends only that server by its socket, restores TMUX_TMPDIR and TMUX in a finally, and throws (keeping the folder) when a failed kill leaves the socket file in place; tests/integration/session-lifecycle.test.ts and tests/e2e/session-management-e2e.test.ts call it in beforeAll and afterAll | session-tests-private-tmux-server.md | the two files plus the helper's neighbours through Turns; each file ten times in a row on the Studio during a screen (Chief f52422e4); receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen and the ten-in-a-row runs.

## Self-action
unbounded-self-action: none; none added: test-only.

## Signal vs authority
No authority added.

## Multi-machine posture
Test-only. Nothing runs outside a test.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** isolation-passed main-check failures since 12 Dec, kill-server calls in tests, private tmux socket helpers
- **Found:** five "server exited unexpectedly" failures in these two files; every test kill-server already names its own socket
- **Differs:** these two files now keep their server up between cases, as production does

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. They held two earlier versions: one on the afterAll and failed-kill cleanup paths (9d3b110b), and one because a hung server's probe could be read as gone (45ab1f6f). On f63b5015 they verified the bundle, parent c7de5a85, tree 54ae2f11 and the manifest. They found that a failed kill keeps the folder unless lstat reports ENOENT, that the environment restore and the partial-setup cleanup are protected by finally, and that no tmux environment override exists in the two suites (78576d16). Their stated limit: a source review only, with the focused screen and the repeated runs reported separately.
