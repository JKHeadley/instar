# The answer of a paired agent to a direct letter reaches the session that asked

## What Changed

When a session asks a paired agent by a direct letter, the answer comes back into the same conversation.

## What to Tell Your User

Nothing to do. Your agent no longer waits for an answer that has already arrived somewhere else.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One look at the list of paired agents, one at the thread that the letter names, and one small write per letter to a paired agent. No model call, no network. Three cases fail without the change. The first sends a real letter to a second agent on a small local server and lets it answer: the answer reaches the asking session, also when the letter named no thread. The second lets the answer come while the letter is still being handed over. The third runs two real servers with real identities and finds the thread kept for the other agent after its pairing was verified, and for nobody before. Three more hold the other side, green before and after: another agent on that thread is moved away, an unverified pairing claims nothing, a thread that has an owner keeps it, and a thread with earlier letters and no owner stays without one. The letter goes also when the owner cannot be written.
