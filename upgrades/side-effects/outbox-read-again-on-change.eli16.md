# A Saved Web Message Is Not Lost From View

**Change class:** correction — corrects: observed: reading one saved message in the web chat answers that it is gone when it was only updated during the read — surface: the read answers gone only when that saved message is gone, and reads again when it was updated

## What this is

When you write in the web chat without a connection, the browser saves your message and sends it later.

## What went wrong

Reading a saved message takes a moment. If the message was updated in that moment, for example because its sending began, the page was told that the message was gone. It was still saved. But a tap on Resume could do nothing, and a tap on Remove could report success and leave the message there.

## What changes

The page now reads the message again when it has changed. It says a message is gone only when it is.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of chat-outbox.js, every caller of its `get`, and our full-run journal since 1 December (499 finished runs)
- **Found:** 2026-11-26, #3722, which added the file; no run whose final result names the browser test
- **Differs:** no earlier change touched how one saved message is read

## What to decide

No action is needed from the owner.
