# A refused message no longer promises a retry nobody makes

## What Changed

When the review of an outgoing message cannot finish, the answer now says that this attempt did not send the message. It no longer claims that the message waits in a queue. The guide for agents is corrected in the same way, also on agents that are already installed.

## What to Tell Your User

Nothing. A message whose review cannot finish is still held back, as before; your agent now knows that it has to send it again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report on 22 December 2026 of a reply that was refused with this promise and never sent again. The path was then followed in the code on 25 December: the sending script stops at this answer, before its queue. New cases: the provider fails before the time limit; the time limit itself is reached; the second confirmation fails; the guide of a new agent; and an update of an existing agent, which changes the shipped sentence once, leaves a sentence the owner wrote alone, and changes nothing the second time. Five of them fail without the change.
