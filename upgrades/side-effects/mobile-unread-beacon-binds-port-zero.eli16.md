# One More Test Lets the Computer Pick Its Port

**Change class:** capability — ladder: not applicable: no config flag, the change only makes one integration test start the boot beacon on port 0 and read the port it bound instead of reserving a port first

## What this is

A test started a small stand-in server on a network port. To pick a free port it asked the computer for one, let go of it, and then started the stand-in on that number. In the gap, another program could take the port, and the test would fail for a reason unrelated to what it checks.

## What changes

The test starts the stand-in on "any free port" and asks it which one it got. Everything the test checks stays the same.

## Why it matters

Test machines run many tests at once, so a free port can be taken in a moment.

## How to undo it

Revert the change.

## Seen before

- **Searched:** Earlier fixes for the same port gap.
- **Found:** 2026-12-19 (server-bound-port-getter, #4788) and 2026-11-23 (lifecycle-fixture-resource-isolation).
- **Differs:** the same fix, applied to one more test that the earlier change did not cover.

## What to decide

No action is needed from the owner.
