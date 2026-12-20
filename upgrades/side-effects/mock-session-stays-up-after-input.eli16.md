# Stand-In Sessions Stay Up Until The Test Is Done

**Change class:** correction — corrects: observed: a stand-in program in the session end-to-end test exits one second after it receives a message, so a loaded machine that looks later finds no session and the case fails — surface: the stand-in programs of that test stay up after they receive a message, until the test ends them

## What this is

One test starts a small stand-in program in place of Claude, sends it a message and checks that the message arrived.

## What went wrong

The stand-in ended one second after it got the message. On a busy machine the test looked a little later than that, found nothing, and failed.

## What changes

The stand-in stays up until the test ends it, like the real program.

## How to undo it

Revert the change. The agent itself is not touched.

## Seen before

- **Searched:** the history of session-management-e2e.test.ts and the test line's record of unsteady tests
- **Found:** the same fault was corrected in this file for `createMockClaudeInteractive`, whose comment says that a one-second exit raced the checks under load; 2026-11-21, #3516, changed the wait of this case
- **Differs:** the first correction left three other stand-ins with the exit, and #3516 changed how long the case waits, which cannot help once the session is gone

## What to decide

No action is needed from the owner.
