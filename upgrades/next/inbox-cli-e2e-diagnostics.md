<!-- bump: patch -->
## What Changed

Three end-to-end tests now report clues when they fail. The feedback tests report inbox counts and error categories when available. The CLI test reports exit status, signal, error category, elapsed time and output sizes. These clues may not establish a cause. Test files only; no product behavior, time limit or existing end-to-end check changed.
- The two feedback inbox tests report, on a missed drain, the drainer's counts and an error category from a closed list; the added summary never carries the raw error text. The drain test's configuration fixture is now fully typed.
- The command-line unknown-command test reports how the tool ended (status, signal, error category, time and output sizes) with every check.

## What to Tell Your User

Nothing. These are internal test diagnostics.

## Summary of New Capabilities

None.
