# The backup of the emergency-stop judge gets the time that is left

## What Changed

When your agent is not sure whether a Telegram message asks it to stop, it asks a second model if the first one does not answer. That second model now has 6.3 seconds instead of 5, so its answer arrives in time more often.

## What to Tell Your User

Nothing to do. A plain "stop" works at once, as before. Requests to stop in other words are understood more often when the first check fails.

## Summary of New Capabilities

None. This is a correction.

## Evidence

From 21 to 23 December 2026 the second model was asked 15 times and answered once; 13 calls ended at the five-second limit. Of 1,348 short answers of the same model in seven days, 56 percent came within 5 s and 70 percent within 6.3 s.
