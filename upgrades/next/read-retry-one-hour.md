<!-- bump: patch -->

## What Changed

When a change has passed its full test run and GitHub cannot be read at the moment of merging, the finished run waits for a retry. That wait ended after ten minutes. It is now up to an hour.

## What to Tell Your User

A longer internet dropout no longer holds up a finished change after the line is back. I keep the result for up to an hour and try again by myself.

## Summary of New Capabilities

None. An existing retry waits longer.
