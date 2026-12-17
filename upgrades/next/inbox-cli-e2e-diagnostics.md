<!-- bump: patch -->
## What Changed

Three end-to-end tests now name the cause when they fail. Test files only; no product behavior, time limit or assertion changed.
- The two feedback inbox tests report, on a missed drain, the drainer's counts and an error category from a closed list, never the raw error text. The drain test's configuration fixture is now fully typed.
- The command-line unknown-command test reports how the tool ended (status, signal, error category, time and output sizes) with every check.

## What to Tell Your User

Nothing. These are internal test diagnostics.

## Summary of New Capabilities

None.
