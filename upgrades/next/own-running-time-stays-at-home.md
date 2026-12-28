# Two machines prove their connection also when one has been running longer

## What Changed

Machines of one agent prove their direct connection also when one has been running longer than the other.

## What to Tell Your User

Nothing changes on any screen. After an update the direct connection between your machines counts as proven again within minutes, also when they were not updated at the same moment.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: that machines which started more than five minutes apart prove each other within a few minutes, and that “ssh-proof-expired” no longer comes every minute. Two whole machines with real keys over real SSH in one test, one of them running 1000 seconds longer, in both directions. A third case gives an updated receiver the number of an older sender: it is ignored. A very large number buys no time, and evidence past its expiry time is refused.
