<!-- bump: patch -->
## What Changed

A looked-up feedback report now says when it is fixed: in which version, and whether this machine already runs it. The evidence is a release note inside the installed package that declares the report fixed. Without one, the receipt still says that no fix is confirmed.

## What to Tell Your User

When you look up a report that has been fixed, you see the version that fixed it and whether your machine runs it already, or whether the fix starts with the next restart.

## Summary of New Capabilities

- `GET /feedback/:id` answers `fix` with `fixed-here`, `starts-with-restart` or `not-confirmed`.
- A release note that holds the line "Fixes report" with the report's number, alone on its line, makes that report's receipt show the fix.

## Evidence

Report fb-135e3043-add was filed on 1.3.1944 and fixed in 1.3.1952. A machine running 1.3.2471 still answered "No fix is confirmed for this report."
