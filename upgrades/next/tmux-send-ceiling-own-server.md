<!-- bump: patch -->
## What Changed

A tmux integration test (tests/integration/tmux-literal-send-ceiling.test.ts) now starts its receiver on its own tmux server, on a private socket and with its own folder for the ready and output files. If that server exits as it starts, the test retries once on a fresh socket and a fresh folder. Every other start failure, a second exit, or a receiver that never becomes ready still fails. After each test it stops its own servers, with a 5 s bound. The three measurements and their assertions are unchanged.

## What to Tell Your User

Nothing. This is an internal test fix.

## Summary of New Capabilities

None.
