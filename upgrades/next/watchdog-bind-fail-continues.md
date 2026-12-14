<!-- bump: patch -->

## What Changed

The fleet watchdog no longer stops part-way through its check when one agent's server has not answered yet. A handled "server not answering" result ended the whole run, so the agents after it went unchecked until the next run, five minutes later. Now the watchdog records the result and goes on to the next agent.

## What to Tell Your User

Nothing to do. After a restart, the watchdog now checks every agent on the machine in the same pass, even when one of them is still starting.

## Summary of New Capabilities

None; a fix. handle_bind_fail in src/templates/scripts/instar-watchdog.sh returns 0 after a handled bind failure.

## Evidence

tests/unit/watchdog-bind-fail-continues.test.ts runs the real template's functions and its real main loop over two agents whose probe fails: before the fix the run ends after the first agent (exit 1, the second never probed); after it, both are probed and the run completes.
