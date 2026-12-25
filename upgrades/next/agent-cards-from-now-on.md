<!-- bump: patch -->

# The request to let agent cards start also works when none is waiting

## What Changed

You can let agent-only work cards start by themselves with one approval. That request could be raised only while at least one such card was waiting. It can now also be raised when none waits; it then covers new cards only. The approval itself is unchanged: one card, confirmed with Face ID.

## What to Tell Your User

I can now ask you once whether my own work cards may start by themselves, also on a day when none is waiting. Anything I send outside still asks you.

## Summary of New Capabilities

- The approval request for agent-only cards no longer needs a waiting card.

## Evidence

Read in the code on 25 December 2026: the request was refused with "nothing-waiting" when the list was empty, and a second check read an empty list as "nothing to approve". The new tests build, check and apply a request with an empty list.
