# Scheduled jobs report failed exits accurately

## What Changed

The regular job monitor now records a failure when a scheduled process exits with a known nonzero status. The backup check already handled that case.

## What to Tell Your User

If a scheduled job stops with an error, its history will show the failure. A connection problem that clears before a successful finish will not by itself count as a failure. Older history stays unchanged.

## Summary of New Capabilities

None. This corrects job reporting.

## Evidence

The real terminal test in tests/unit/dead-job-pane-cleanup.test.ts compares exits zero and three and checks that interactive sessions keep their previous behavior.
