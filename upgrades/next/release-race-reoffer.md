<!-- bump: patch -->

## What Changed

A change that passes its full test run is no longer tested again from scratch because a release commit landed in the few seconds before it was handed over for landing.

## What to Tell Your User

Now and then a passing change was set aside and tested again for about 20 minutes, only because the automatic release commit of the change before it arrived at the wrong moment. It is now offered for landing once more, with the same checks as before, and lands when only release commits were added. A real change on main still means a new test run.

## Summary of New Capabilities

A pass declined because main moved gets one more offer through the existing release proof and live checks before any new run is asked for.
