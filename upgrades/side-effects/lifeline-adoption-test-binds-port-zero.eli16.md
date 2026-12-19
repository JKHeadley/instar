# A Test Takes a Free Port Itself Instead of Reserving One

**Change class:** capability — ladder: not applicable: no config flag, the change only lets one e2e test bind its own loopback health server to port 0 and read the port back

## What this is

One end-to-end test needed a free network port for a small stand-in server. It asked the computer for a free port, let go of it, and only later started its server on that number. In that gap, any other program could take the port, and the test would fail for a reason unrelated to what it tests.

## What changes

The stand-in server now asks for any free port when it starts, and the test reads which port it got. There is no gap any more.

## Why it matters

Test machines run many tests at once, so a port that is free one moment can be taken the next.

## How to undo it

Revert the change.

## Seen before

- **Searched:** Earlier fixes for port clashes in tests.
- **Found:** 2026-11-23 (lifecycle-fixture-resource-isolation).
- **Differs:** That one fixed other files the same way.

## What to decide

No action is needed from the owner.
