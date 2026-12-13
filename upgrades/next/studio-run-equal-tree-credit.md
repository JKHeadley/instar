# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Local Verify can now use a complete successful run performed on the Studio itself to credit a squash merge with the exact same tested tree. That run also establishes the local main-verification baseline. The existing signed proof remains required for runs completed by a peer.

## What to Tell Your User

When a change tested on this machine lands with the same tree, Local Verify can skip repeating the full check and use that successful run as its local baseline. If the run was incomplete, used a different tree or configuration, or is too old, the full main check still runs.

## Evidence

Service tests replay the Studio-run landings for pull requests 4558 and 4563, verify that their exact local runs establish the baseline, and show that a stopped run with only 715 unit tests and missing gating lanes cannot earn credit.
