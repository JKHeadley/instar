# A restart with nothing to do sends no acknowledgment

## What Changed

When a conversation is restarted and nothing is open, the agent is no longer asked to send "Got it, looking into this". Before, its instructions contradicted each other.

## What to Tell Your User

Nothing to do. A question that was still unanswered before the restart is answered as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The real function that starts a conversation, with made-up content. No conversation was started and nothing was sent. Whether a model then stays silent is only seen after the installation; that look is owed. Seven new cases, five of which fail without the change: no acknowledgment is asked for after a start in a running conversation, in one without history, with a notice from the agent itself, and with a first order carried over; and the instructions still say how to send, and what to do once a message arrives. Two hold before and after: with a real message, every letter is as before.
