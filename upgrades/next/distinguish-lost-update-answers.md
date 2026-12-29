# Report an uncertain update when the answer is lost

## What Changed

Report an unknown outcome when the answer has no usable reason, the gateway fails or the returned version does not confirm the requested update.

## What to Tell Your User

If an update answer is lost, check the running and installed versions on the other computer before trying again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The end to end test checks the reported result and counts requests for each simulated reply. A timed out request reported a refusal before the receiving computer answered. The test reproduces the misleading reply with a gateway timeout.
