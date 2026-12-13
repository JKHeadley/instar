<!-- bump: patch -->

## What Changed

The queue that brings stopped conversations back now reads the right session limit. It checked a setting name that most agents do not use, so it fell back to a limit of 10. On a machine running more than 10 sessions it never brought anything back. On the Studio, after a long pause was lifted on 10 December, three waiting conversations stayed stuck for hours while the queue reported itself blocked by the session limit 36 times. It now reads the same session limit as the rest of the agent (24 on the Studio), and an older top-level setting still counts when the newer one is absent.

## What to Tell Your User

Nothing needs telling. A conversation that stops for a restart or an update now comes back by itself instead of waiting for the next message.

## Summary of New Capabilities

None. The revival queue and the liveness check honour the configured session limit.

## Evidence

Studio, 10-11 December: the resume queue log shows only gates-blocked rows after the pause lifted at 18:27 UTC (36 for the session limit), with 17 sessions running and the limit read as 10; three entries stayed queued with zero attempts. Unit tests: the nested setting is read, wins over the old one, the old one counts when the nested one is absent, the default applies when neither is set; a wiring test pins the drainer's check to the shared reader.
