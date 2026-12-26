# Messages sent while Slack was cut off are found after a restart

## What Changed

If Slack is cut off and the server is restarted in the meantime, the latest message sent during the outage is now found. Before, it could be lost.

## What to Tell Your User

Nothing to do. If several messages were sent in one channel during an outage, the agent is given the latest one, as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A made-up Slack and a simulated clock only. No real message was sent, and no real channel was read. Eight new cases with a made-up Slack, six of which fail without the change: a message that came before the last save is found; it is handed over once and not again at the next restart; the start of the outage is kept while Slack refuses to answer; what was handled before the restart is not handed over again; a failed attempt to connect does not move the start; and a second outage counts from its own start. Two hold before and after: a failed first attempt at the start is not an outage later, and without an outage the look goes back to the last save only.
