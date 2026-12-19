# Two More Tests Let the Computer Pick Their Port

**Change class:** capability — ladder: not applicable: no config flag, the change only makes two end-to-end tests start their servers on port 0 and read the port they bound instead of reserving a port first

## What this is

Two tests started the agent's server on a network port they picked by asking the computer for a free one, letting go of it, and then starting the server on that number. In the gap, another program could take the port, and the test would fail for a reason unrelated to what it checks.

## What changes

Both tests start the server on "any free port" and ask it which one it got. One of them also tells the server's own settings that port, because it calls itself during the test. Everything the tests check stays the same.

## Why it matters

Test machines run many tests at once, so a free port can be taken in a moment.

## How to undo it

Revert the change.

## Seen before

- **Searched:** Earlier fixes for the same port gap.
- **Found:** 2026-12-19 (server-bound-port-getter, #4788; lifeline-adoption-test-binds-port-zero, #4787) and 2026-11-23 (lifecycle-fixture-resource-isolation).
- **Differs:** two more tests of the same shape.

## What to decide

No action is needed from the owner.
