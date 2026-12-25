# The figures show when the stop check ran out of time

## What Changed

The figures counted a call of the stop check as good when its answer came after the check had stopped waiting. Such a call is now counted as an error by time-out, with its real cost.

## What to Tell Your User

Nothing to do. If you ask your agent how well its checks work, the answer now includes the stop check that ran out of time.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report of 24 December 2026: 281 calls, no error in the figures, repeated time-outs in the log. How many of the 281 were late is not known. The tests use the real counting place with a late answer, a late failure and an answer in time. Each leaves exactly one line, with the cost, and only the late ones are errors.
