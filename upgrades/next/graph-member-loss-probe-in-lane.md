<!-- bump: patch -->

## What Changed

Before removing a lost machine from a shared conversation graph, the agent checks that every other machine has been asked for its latest state. That check ran alongside the agent's regular 10-second background check of the same machines. When the two asked the same machine at the same moment, the second question cancelled the first, and the first answer was recorded as unverified. A healthy machine could then be listed as untrustworthy until a later check cleared it. The removal check now takes its turn in the same one-at-a-time queue as the background check, so the two no longer collide. The removal request also gets more time before it gives up, because it may now wait for the background check to finish.

## What to Tell Your User

Nothing to do. Removing a lost machine may take up to tens of seconds longer while other graph work finishes, and it no longer marks a healthy machine as unverified by mistake.

## Summary of New Capabilities

- None; this is a correction to existing member-loss planning.

## Evidence

The collision was reproduced in a test on the Mac Mini on 5 Dec 2026, where two overlapping checks of the same machine left a false unverified record. A new unit test holds the queue with background work and confirms the removal check waits for it, and that later work waits for the removal check.
