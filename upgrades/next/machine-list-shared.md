# Every machine hears of a new pairing

<!-- bump: patch -->

## What Changed

A new machine is paired with one of an agent's machines. The others were never told, unless the machine list travelled by git. The machine in charge now sends the public entries of the machines it knows with the signed lease message that it already sends to all others. A receiver adds the machines it does not have. It changes nothing about a machine it already knows, and a removed machine stays removed.

## What to Tell Your User

When you add a computer, all my other computers now know it too. Nothing has to be set up a second time.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 23 and 24 December three of one agent's five machines had an incomplete machine list. One of them refused about 3,700 requests a day for shared conversations and had missed three confirmations for a week. Adding the two missing entries by hand ended it within seconds. New cases in `tests/integration/mesh-endpoint-propagation.test.ts` and `tests/unit/HttpLeaseTransport-mesh.test.ts` fail on the code before this change.
