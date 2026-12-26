# A clear request to stop is acted on at once instead of being left to a backup

## What Changed

A message that is probably a request to stop now ends the work in that conversation at once. Before, this needed near certainty, and otherwise a second model that mostly did not answer.

## What to Tell Your User

If you write Kill it, now, or Stop, that is the wrong folder, the agent stops.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 26 December 2026, live question, three times each: 30 invented requests to stop, lowest 0.44; 30 invented messages that only sound like one, highest 0.29; 85 ordinary messages of the week, highest 0.17. One planned case fails without the change and passes with it: a message judged at 0.47 stops the work and the backup is not asked. A control case shows that 0.25 is no stop and asks nobody. The older cases about an unsure answer now use 0.3 instead of 0.5; none was dropped.
