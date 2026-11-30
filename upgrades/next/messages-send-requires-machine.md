<!-- bump: patch -->

## What Changed

Sending a message to another session with a missing "machine" in the address now fails right away with a plain error that says what to put there ("local" for this machine, "*" for any, or a machine id). Before this, the missing machine slipped through the check for "is this a message to another computer", and the send failed with a confusing message about a session generation not being proved, or a machine called "undefined" not being known. The machine is deliberately not guessed: filling in "local" could quietly send a message meant for another computer to the wrong place. Messages that name a machine behave exactly as before.

## What to Tell Your User

If one of your agents' messages to another session failed with a puzzling error about a session generation or an unknown machine, it will now say plainly that the address needs a machine. Nothing else changes.

## Summary of New Capabilities

The message-send route refuses a missing or blank target machine with a clear 400 error, with tests for the refusal and for the machine forms that still work.
