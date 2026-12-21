<!-- bump: patch -->

## What Changed

When a change stays within Local Verify and its supporting files, the local push check can select tests that import the changed code directly. It keeps the route checks and changed tests together within the existing limits. A missing execution report or an unexpected case count fails that check, including on a retry.

## What to Tell Your User

Nothing. This affects contributors running local checks before a push.

## Summary of New Capabilities

None for agent users.

## Evidence

The selector tests cover tracked files, the required checks and the case budget. The runner fixture exercises a retry that returns no results. Full shared verification still decides whether the change can land.
