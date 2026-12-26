# A pin to a computer that is gone no longer keeps a conversation stopped

## What Changed

When a stopped conversation is to be started again, the server first looks who owns it. If it is this computer, the conversation is started. Only without a known owner does a pin to another computer refuse the start.

## What to Tell Your User

If one of your computers fails, a conversation that another one has taken over is started again there, also if it was pinned to the failed one.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Not seen in use. The gap was found by reading the code on 26 December 2026. One planned case fails without the change and passes with it: owner here, pin elsewhere, asked twice, started. Control cases show that a remote owner, a pin without an owner, and a pin with an unreadable owner still refuse. All computers in the tests are made up.
