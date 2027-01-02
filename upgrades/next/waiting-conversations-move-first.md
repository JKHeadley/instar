# Conversations where a person is waiting move first when a computer goes away

## What Changed

When the leading computer takes over conversations from one or more gone computers, it now moves conversations where a person is waiting for an answer first, then conversations where a person wrote within the last day, and then the rest, keeping the original order inside each group. If the priority reading fails, the old order stands.

## What to Tell Your User

If one of your agent computers goes away, conversations where someone is waiting for an answer now move to another computer ahead of quiet ones. You do not need to change any setting, and nothing on screen changes.

## Summary of New Capabilities

When a computer goes away, the agent moves conversations where a person waits for an answer first, then those a person wrote in within the last day, then the rest.

## Evidence

Ten planned cases fail without the change. Seven cases cannot run without the change, because the functions they test are new; three fail on their comparison: two because the old order comes out of the engine, one because the server does not hand the readings to it. Unit tests check the three-group ordering, multi-message best-rank selection, fallback on missing or throwing reads, filtering of agent, relay, and automation rows, app-typed messages in the last leader copy, single-claim-per-round ordering, two gone computers at once, declined moves staying declined, and server wiring. The integration test checks never-silent person message reading with answered, unanswered, agent-signed, and disabled states. The end-to-end test sends an unanswered message over the same transport a leader uses and checks that its conversation sorts ahead of others; it calls the ordering itself and does not run a whole takeover. The wiring in the server is checked by reading its source.
