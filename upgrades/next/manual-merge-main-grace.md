# Give a marked manual merge one minute before routine main starts

<!-- internal-only -->

## What Changed

After a verified current-base handoff finds a marked manual-merge hold, routine checks on that base can wait for up to sixty seconds. Both machines apply the hold and release it as soon as main advances. Unhealthy main, required checks and the scheduling ceiling bypass the wait.

## Evidence

The focused fixtures cover the hold, release without renewal, expiry and the must-run bypass.
