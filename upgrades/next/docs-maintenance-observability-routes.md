<!-- bump: patch -->
## What Changed

The reference docs gain a page describing eight maintenance routes that had no documentation: seven read routes and one maintenance action (POST /sessions/claude-binary/prune, which runs one prune pass), and those routes are listed in the API reference. This is documentation only; no code changes.

## What to Tell Your User

Nothing changes in how I work. The documentation of my server's maintenance routes is more complete.

## Summary of New Capabilities

None.

## Evidence

The docs-coverage check counts the eight routes as documented. The coverage-floor failure this answered was main CI run 41856339980 on 2026-11-04 (`route 54% < 55%`); the route percentage is not re-measured at this head.
