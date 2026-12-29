# A message of another agent that had to wait is admitted again when it goes out

## What Changed

A waiting message of another agent goes out with the trust that holds when it goes out, and never with more than at its arrival.

## What to Tell Your User

If you lower or withdraw the trust of another agent, this now also counts for its messages that are still waiting. Messages of agents whose trust did not change arrive as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One look into the trust record for each start of waiting messages, and none while they wait. No timer is added. 16 cases fail without the change, all with invented agents: trust unchanged, lowered and raised; trust withdrawn, where nothing starts and the reason is noted; trust that cannot be read, where the message waits and goes out once when it can be read again; each of the four ways in with the real trust record; a message that began to wait before this version; and a server that cannot ask, where the message waits.
