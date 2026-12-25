# Reading the Work Board no longer holds the server for seconds

## What Changed

GET /work-board, GET /mobile/work-board and the Needs-you list show how many cards the agent has withdrawn on each of the last 14 days. For that the server asked for the day of every withdrawn card, and each time it also searched for the end of that day in steps of 15 minutes, which nobody read. The end of the day is now worked out only when it is read: once when the agent opens a card, for the daily limit. This also helps a board that was cleaned up before the update.

## What to Tell Your User

Your agent answers faster: looking at the Work Board or the Needs-you list no longer stops everything else for a moment.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner, with the real parts and a made-up board of 900 cards, 400 of them withdrawn: the count by day took 1,070 milliseconds before and 25 after, in the same run and with the same result. Five new cases with the real parts of the board. Two are planned to fail without the change: a board with 900 cards withdrawn earlier is read with at most one date formatter for each day asked, and opening one more card looks for the end of one day only. Both count formatters; beside the first stands a wide limit of two seconds. Three are controls that pass before and after: the day and its end on an ordinary day and on both days when the clocks change, a copy and a JSON text of the answer, and the refusal over the daily limit with the time when it starts anew.
