# The Hook Test Lets the Computer Pick Its Port

**Change class:** capability — ladder: not applicable: no config flag, the change only makes one end-to-end test start its server on port 0 first and write the agent files with the port it bound

## What this is

A test of how the agent receives events from Claude Code picked a free network port, let go of it, set up the agent's files for that port, and only then started the server on it. In the gap another program could take the port, and the test would fail for a reason unrelated to what it checks.

## What changes

The test starts the server first on "any free port", asks which one it got, and then sets up the files for that port. Everything the test checks stays the same.

## Why it matters

Test machines run many tests at once, so a free port can be taken in a moment.

## How to undo it

Revert the change.

## Seen before

- **Searched:** Earlier fixes for the same port gap.
- **Found:** 2026-12-19 (server-bound-port-getter, #4788) and 2026-11-23 (lifecycle-fixture-resource-isolation).
- **Differs:** this test needed the port before the server started, so the order of its steps changes.

## What to decide

No action is needed from the owner.
