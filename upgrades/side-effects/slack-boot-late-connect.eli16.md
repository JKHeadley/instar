# Slack comes back by itself after a slow start (plain-English overview)

## What is wrong today

When the agent's server starts, it opens a live connection to Slack, a bit like picking up a phone line. It gives that 15 seconds. If the network is slow at that moment, which happened several times this morning, the server gives up on Slack completely and does not try again until the next restart. Oddly, the low-level connection keeps trying in the background and often succeeds a minute later, but the server has already thrown away the part that answers Slack messages. So Slack stays dead on that machine. On 6 December the Laptop went 35 minutes with no Slack after a 10:10 restart, and the update safety check counted that as a fault that would roll back a good install.

## What already exists

The Slack connection already knows how to reconnect after a drop: it waits a second, then two, then four, up to a minute between tries, and never stops. The server also already knows how to pick up messages that arrived while Slack was briefly disconnected.

## What changes

If the first connection is not ready in 15 seconds, the server simply carries on starting and keeps everything Slack-related switched on. The existing reconnect logic finishes the job when the network recovers, and the usual catch-up then fetches any messages sent in the gap. If Slack is still not connected a minute later, the agent reports it as down so someone can see it. If Slack refuses because the token is bad or revoked, that is still treated as a real failure: the start fails and the reason is reported. The leftover timer from the old code is now cleaned up.

## Safeguards

- The server never waits on Slack for more than 15 seconds.
- A bad token is never retried forever; it fails clearly.
- A short network dip no longer raises an alarm; a real outage still does, after one minute.
- The change can be reverted on its own. It stores nothing new and changes no settings.

## What you need to decide

Nothing. This is a bug fix inside an approved area of work. It is tracked as CMT-2842 and was asked for by the Chief of Staff on 6 December.
