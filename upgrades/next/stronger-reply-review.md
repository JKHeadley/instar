# A second way to check outgoing replies

## What Changed

The agent can ask a stronger model to review a reply first and use the usual fast model if the first review gives no usable answer in time.

## What to Tell Your User

Development agents now try a stronger reviewer first. Other agents keep their usual reviewer unless you turn this option on.

## Summary of New Capabilities

The agent can ask a stronger model to review a reply first and use the usual fast model if the first review gives no usable answer in time.

## Evidence

Two simulated timing cases check the fallback. In one, the fast review starts at ten seconds and refuses at 11.5 seconds. A late approval at eleven seconds cannot replace its verdict or reference. In the other, the first reviewer stays silent and the fast review starts halfway through a one second budget. Live review time must be measured before landing. The simulated cases do not establish live response times. Before widening the rollout, compare the rate of good replies held, missed faults, fallback frequency and median and upper tenth review times with the previous reviewer over two days. Grade claims about past events separately. Check capacity for each agent. The registered ladder targets a reviewed default after staged evaluation. The change can land only if the timing check passes.
