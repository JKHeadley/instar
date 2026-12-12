# Prefer the configured verification peer and protect concurrent runs

## What Changed

The existing default-off dispatch setting can offer a ready change to a configured peer for up to two seconds before starting it on the Studio. The Studio can run a dependent alongside the peer only when it is pinned to that peer's exact attempt on current main.

## What to Tell Your User

When your line steward enables this setting, a ready change can go to the faster machine first. Independent changes wait their turn so one merge does not invalidate another machine's test run.

## Summary of New Capabilities

The live routine main dispatch policy supports a preferred peer and checks the direction and base of any concurrent stacked change before either machine starts it.

## Evidence

Mini screens 765, 772 and 776 covered the preferred-peer offer, the directional stack guard and their composition.
