# Slow connections no longer end as network errors

## What Changed

Node gives up on an address after 250 ms when a host has more than one address. On a machine without IPv6 that ended healthy but slower connections with `ETIMEDOUT`. Every process started through the Instar CLI now waits up to 2 seconds.

## What to Tell Your User

On a slow internet line I now lose fewer requests, so accounts and other machines are less often shown as unreachable when they are fine.

## Summary of New Capabilities

None. A value set on purpose with Node's own option is kept.

## Evidence

On one Mac on a slow line, with connections opened at the same moment: 70 of 84 failed with 250 ms and 3 of 84 with 2,000 ms. Unit tests reproduce the failure and the success on a local server.
