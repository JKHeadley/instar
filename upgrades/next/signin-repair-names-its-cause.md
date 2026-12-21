# Failed sign-in repairs name their cause

## What Changed

When a browser sign-in repair fails, Instar now names the error macOS gave and records whether the screen was locked or asleep. Notices about an exposed key, a grant to revoke or an authorization for someone else no longer expire like ordinary notices. An ordinary expired or revoked sign-in token still does.

## What to Tell Your User

When I cannot sign an account back in, I can now tell you why, for example that the screen was locked. Security notices no longer disappear before someone has handled them.

## Summary of New Capabilities

A failed repair can carry one record named `screen-state-at-failure`.

## Evidence

Unit tests cover the error names, the screen readings, a cancel during the reading and both sides of the notice rule. A real macOS error was read once by the reviewer. A real sign-in and a locked screen were not tested.
