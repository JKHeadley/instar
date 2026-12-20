## What Changed

When a helper machine accepts a change for testing and then stops answering, Local Verify no longer waits up to an hour before running that change somewhere else. If every check on the helper has failed for 10 minutes without a break, and the travel fallback is explicitly switched on for that helper, the change is taken back, cancelled on the helper, and run here.

## What to Tell Your User

Nothing changes for you while ordinary changes are reserved for one helper machine. If that reservation has been switched off because the helper went away mid-test, for example when a laptop was closed or left the network, a change it had already accepted is tested on the main machine after about 10 minutes of silence instead of an hour.

## Summary of New Capabilities

None. One new limit, PEER_LIMITS.ordinarySilentMs (10 minutes), and one new audit reason, ordinary-peer-silent.
