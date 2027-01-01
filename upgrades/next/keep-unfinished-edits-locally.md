# Keep a local list of unfinished edits without waking a session

## What Changed

An agent with a local cleanup process can keep its list of unfinished edits without messaging another session.

## What to Tell Your User

No action is needed. Anyone using a named reader continues to receive the existing reports.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The previous server returned before recording a finding if no session accepted the report. The new option makes a successful local write sufficient. Tests cover an interrupted write, retry after a partial batch, the first scan after restart and a missing checkout.
