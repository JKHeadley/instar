# Two Session Tests Get Their Own Tmux Server That Stays Up

**Change class:** no-behaviour-change — test only: tests/integration/session-lifecycle.test.ts and tests/e2e/session-management-e2e.test.ts each start their own tmux server with exit-empty off, as production keeps it, so it cannot exit between cases; no shipped file changes

## What this is

Some tests start real tmux sessions, the terminal windows the agent's sessions run in. Tmux runs a small server that holds those sessions. In the product, Instar always tells that server to stay up even when its last session closes. The test setup skips that step for every test file, so in tests the server shuts itself down whenever its last session ends.

Two test files close their sessions after each case and then start a new one. If the new one arrived while the old server was still shutting down, tmux answered "server exited unexpectedly" and the test failed. That happened five times in main checks since 12 Dec, and each time the file passed when run alone.

## What changes

- session-lifecycle and session-management-e2e each start their own tmux server in a private folder before their first case, set to stay up the way the product sets it, and read the setting back.
- At the end they stop only that server and put the environment back.
- No other test file's tmux server changes, and no product code or shared test setup changes.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the main-check failures since 12 Dec that passed alone (Scaling's list), tests that end tmux servers, and the test helpers for private tmux sockets.
- **Found:** five "server exited unexpectedly" failures in these two files. Every test that ends a tmux server already ends its own. tests/helpers/shortTmuxSocket.ts and fixtureEngineClis.ts give other files private sockets.
- **Differs:** this is the first fix that keeps the test's server up between cases, which is what production does and what the failures lacked.
