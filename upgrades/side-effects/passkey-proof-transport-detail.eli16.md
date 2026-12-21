# A Passkey Proof's Browser Failure Names Its Code and Stage

**Change class:** capability — ladder: not applicable: no config flag, a passkey proof's transport failure also records the browser driver's fixed error code and the stage reached, never the raw error text

## What this is

The agent can prove that a stored passkey still signs in, by driving a real browser through a sign-in. When the browser itself fails partway, the proof reports "unknown", and until now it kept only the error's broad kind, so nobody could tell whether the browser failed to start, to load a page, or to accept the key. A test failed this way on 20 December, and its cause is still open for that reason.

## What changes

The proof now also records two short facts when the browser fails: the browser tool's own error code, if it is one of the known fixed codes, and how far the proof got. Any other error text is recorded only as a fixed category, because browser error text can include a web address, an account or a key, and those must never reach a log.

## How to undo it

Revert the change.

## Seen before

- **Searched:** recent passkey test failures and how the proof reports browser errors
- **Found:** on 20 December one passkey test failed with a known browser code, and another failed with the code lost
- **Differs:** keeps the existing reason and adds only the code and the stage

## What to decide

No action is needed from the owner.
