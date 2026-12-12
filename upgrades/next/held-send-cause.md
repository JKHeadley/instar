<!-- bump: patch -->
## What Changed
When the agent's own Telegram send limiter briefly refuses a reply, the reply is retried within about two seconds instead of waiting about a minute, for the refusals that clear on their own: a send permit that ran out during a moment of heavy load, a full one-second send window, or a limiter still starting up. Refusals that do not clear on their own keep the old 30-second pace. Every such refusal now writes one log line naming its actual cause, so a slow reply can be traced.

## What to Tell Your User
Some of your agent's replies were arriving about a minute late, even though nothing was wrong with them, because a brief internal limit made them wait a full retry cycle. Those replies now go out within a couple of seconds. You do not need to do anything.

## Summary of New Capabilities
No new capability. Quick-clearing send refusals are retried sooner, and each refusal's cause is logged.

## Evidence
On 12 Dec 2026 the never-silent incidents showed 14 sends held as credential-capacity-unavailable, each 40 to 60 s (one 222 s), all delivered, including two of the Chief of Staff's messages to the owner (55 s and 43 s). From the code: every non-lease capacity refusal was paced at the 30 s first backoff step, and its cause was not logged. Unit tests cover the 2 s step for a quick-clearing cause, the 30 s step for a lasting one, and the log line for an unexplained refusal.
