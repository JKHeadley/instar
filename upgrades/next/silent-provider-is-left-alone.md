# A model provider that stops answering no longer holds up every check

## What Changed

When a model provider stops answering, the checks of an agent go on at once instead of waiting half a minute each.

## What to Tell Your User

When a model provider did not answer, your agent could take minutes for things that take seconds, because every check waited for it. Now it notices after two tries, goes on without that provider for a minute and then tries again. You need to do nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Replayed over the real calls between 7 and 26 December 2026: 2,026 of 5,979 hopeless waits spared, 27 hours, and 731 later answers turned away, 0.4 percent of the calls. With an invented clock: two time limits in a row and a minute without an answer open the breaker, one good answer keeps it closed, many calls that end together open it once and send one trial call. A usage limit behaves as before. When no engine answers in the time the check has, a possible stop still goes to the session, with the line before it.
