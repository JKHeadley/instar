# Tests of the Telegram Sender No Longer Wait at Every Start

**Change class:** correction — corrects: observed: every test that opens the Telegram sender sits through its 1.25 second quiet start, although only the restart of a sender needs it — surface: a test option shortens that start; the server never passes it and keeps the full pause

## What this is

The part that sends Telegram messages waits 1.25 seconds when it starts. That keeps it from sending at the same time as the copy it replaces.

## What went wrong

The tests start this part again and again, with no older copy running. Each test still waited.

## What changes

A test can now switch the wait off. The real server has no way to do so and waits as before. One test still goes through a real restart and checks that the wait happened.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of TelegramOriginRuntime.ts and OriginEgressCapacity.ts, and every test that opens the runtime
- **Found:** 2026-09-08 #2010 (the pause was added), 2026-11-21 #3622 and 2026-12-12 #4648 (later changes to the same class, which left the pause as it is)
- **Differs:** none of them let a test shorten the pause

## What to decide

No action is needed from the owner.
