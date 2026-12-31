# A quiet run can see its recent goal in a reminder

## What Changed

When the agent needs a reminder to report progress, the reminder can include the goal from a recent summary of the same conversation. The agent sees when the summary was made and that it may be wrong.

## What to Tell Your User

Your agent gets a reminder of what it was working toward before it writes a progress update. You receive no extra message.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The fresh goal case failed on the previous implementation. All 32 tests in the selected file passed in each of three focused runs with the change. Tests used an invented run and a local summary. A goal exactly one hour old was included. Older, future, damaged or mismatched summaries left the reminder unchanged.
