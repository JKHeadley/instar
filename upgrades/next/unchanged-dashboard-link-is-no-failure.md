# An unchanged dashboard link is no failure

## What Changed

Refreshing the pinned dashboard link counted as a failed job when the link had not changed. It now counts as what it is: nothing to do.

## What to Tell Your User

Your agent no longer reports trouble just because the dashboard link stayed the same.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seven reports (90376dd2, b5060574, ba94f11b, 8bcbdb5c, 0a408b70, 160310f2 and e5cce900), received between 18 and 21 December 2026. The new tests cover a repeat after a restart, a link that changes and changes back, an edit without a clear answer, an edit still under way, a mark that cannot be deleted, a replaced message, and the answer of the route.
