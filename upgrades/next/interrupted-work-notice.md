# You are told about interrupted work, and only about that

## What Changed

When the server closed a session, it prepared a notice for the conversation. At the next start another part of the server took these notices over from the outbox, closed them as "outcome unknown" and never sent them. So nobody learned that work had been interrupted. Sending all of them would be wrong too: nearly all were about idle sessions, and one restart could prepare dozens.

Now the decision is made when the session closes. A notice is prepared only for work that was stopped before it was finished and has no restart in line. It goes once into the conversation it concerns; more than three within ten minutes become one message in the agent's main conversation. A conversation that runs again by then, or that another machine has taken over, gets no notice. Interrupted background work that belongs to no conversation is reported where agents look, not to a person. Idle, finished and already dead sessions, scheduled jobs and sessions that start again by themselves are recorded in the log and never sent. The notices keep their own delivery with repeats. Notices prepared by an older version are closed unsent.

The settings `perTopic`, `maxImmediatePerFlush` and `coalesceWindowMs` under `monitoring.reapNotify` are gone; leftover values do nothing.

## What to Tell Your User

If I am stopped in the middle of something and will not start again by myself, I tell you once in that conversation. Write there and I'll carry on. I no longer tell you about sessions that were simply closed.

## Summary of New Capabilities

A notice about interrupted work reaches its conversation. It has its own kind, "Work that was interrupted", which can be switched off. If you had switched off "Session housekeeping", it stays off.

## Evidence

Observed on one server over 23 days: 443 notices prepared, none sent, 3 of them about interrupted work without a restart. Tests: a notice in the real outbox survives the start-up import and is sent exactly once; every other waiting row is still taken over; 37 dead sessions after a restart give no message; one interrupted session gives one; four give one together; rows from before the update stay unsent; a conversation that moved to another machine or runs again is not told.
