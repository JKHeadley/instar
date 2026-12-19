# The Server Can Say Which Port It Got

**Change class:** capability — ladder: not applicable: no config flag, the change only adds a read-only getter for the port the server and the boot beacon actually bound, and three tests use it instead of reserving a port

## What this is

Some tests start the agent's server, or the small stand-in that answers while the server boots, on a network port. To pick a free port, they asked the computer for one, let go of it, and only later started the server on that number. In that gap another program could take the port, and the test failed for a reason unrelated to what it tests.

## What changes

The server and the stand-in can now say which port they actually got. The tests start them on "any free port" and read the answer, so there is no gap. Nothing else about the server changes.

## Why it matters

Test machines run many tests at once, so a port that is free one moment can be taken the next.

## How to undo it

Revert the change.

## Seen before

- **Searched:** Earlier fixes for port clashes in tests.
- **Found:** 2026-11-23 (lifecycle-fixture-resource-isolation).
- **Differs:** That one fixed tests that started their own small servers. These tests start the real server, which could not report its port before.

## What to decide

No action is needed from the owner.
