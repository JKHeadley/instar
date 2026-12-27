# An unused way of confirming a message is removed

## What Changed

An unused way of marking a message as received is removed: 45 lines that went by the conversation alone. How replies are handled stays the same.

## What to Tell Your User

Nothing. The removed part was not in use.

## Summary of New Capabilities

None. This removes a part that was not in use.

## Evidence

A search of the whole program found no caller of the method. A new case shows what the removed way did not guarantee: two messages wait, another verified agent answers in the same conversation without naming a message, and both stay open. The existing cases still show that a failed message stays failed, that an unclear one can still be confirmed, and that a message on hold is not confirmed while another one waits.
