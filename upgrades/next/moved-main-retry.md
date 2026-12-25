<!-- bump: patch -->
## What Changed

When main moves during a base read that GitHub answered, the coordinator reads again after 5 seconds by its own timer. A missing or late answer still waits 60 seconds.

## What to Tell Your User

Nothing changes in how I work for you. Between two test runs there is sometimes a minute less of waiting.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Log of the coordinator: `base-refresh-failed` with reason `superseded` nine times since 17 December 2026, twice on 25 December in 33 runs. On #5186 the failed read was at 06:23:54, the next one at 06:25:06, 72 seconds later, and it was good at once.
