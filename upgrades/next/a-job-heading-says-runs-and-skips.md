# The history of a scheduled job is headed "Runs and skips", because it shows both

## What Changed

On the Schedule page of the dashboard, the history of a job is now headed "Runs and skips" instead of "Last 20 runs", because it always showed both.

## What to Tell Your User

Nothing to do. Tap a mark, or "Show all", to see whether the job ran or was skipped, and why.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped page of both versions in Chrome on 25 December 2026, made-up data, seven kinds of history: only skips, mixed, one run, nothing, not readable, still loading, more than twenty. Before: "Last 3 runs" above three skips, "Last 1 runs" above one run, "Last 20 runs" above nothing. After: "Runs and skips" in all seven, with the same marks. Eight cases run the shipped page and open the sheet of a job. Seven fail without the change: only skips; runs and skips together; a single run; nothing recorded; a history that cannot be read; the heading while loading; more than twenty entries, opened with "Show all". One passes before and after: each mark still says what happened when it is tapped, newest first.
