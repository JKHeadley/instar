# A failed read at the hand-off is asked once more

## What Changed

When a finished change is handed over for landing and the read of its pull request fails, the read is made once more at once instead of waiting for the next round.

## What to Tell Your User

Nothing to do. After a short network failure at the moment of landing, the question is asked again at once, so a finished change need not always go back to waiting.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The counts come from the log of the test line since 30 November 2026. The new case replays a read that fails and then answers; without the change it fails. On 25 December the failed read ended after 10.5 seconds with a network timeout, and the next one, 85 seconds later, was answered.
