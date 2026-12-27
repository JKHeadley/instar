# A slow line no longer uses up the daily checks for a locked-out Codex account

## What Changed

When Jev does not answer in time, the device-limit judge stops there. The verdict is undecided with the reason no-answer-in-time, and the second engine is not asked. A call that got no answer does not count toward the daily limits. A reply that cannot be read does count. Rows in logs/codex-device-limit.jsonl name the day of each counted call in callDays.

## What to Tell Your User

If the internet connection is slow for a while, your agent still notices afterwards when a Codex account has been locked out. Before, the failed attempts could use up the checks for the whole day.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted in the call record between 6 and 22 December 2026: 96 calls to the second engine, all ended at their limit of 15 seconds, each after the first check had ended at 1.5 seconds. Fourteen refused reads were turned away on 22 December. Three questions without an answer leave the day untouched, and the next one is judged, also after a restart. The second engine is not asked when the first runs out of time; it is asked when the first fails in another way. An unreadable reply counts, a refused connection does not. A call from before midnight gives nothing back to the new day, and a question that runs across midnight counts one call for each day.
