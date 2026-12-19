# Queue pace counts three kinds of change correctly

## What this is

Queue pace is the hourly tally that says whether each pile of work is shrinking or growing: promises,
self-improvement items, feedback reports to sort, and fixes. Each hour it compares what came in and
what got done with the list of open items. When the two disagree, it marks that hour as "count
drift": it doesn't trust its own number, and the pile shows as "unknown" for a while.

While we checked whether queue pace was ready for every agent, we traced each count-drift hour on
Echo back to the items that caused it. None of them was a lost item. Each one came from a change the
tally did not know how to read:

1. **An improvement item opened and closed within the same hour.** The tally saw it close but never
   saw it open, because it only looked for openings among items still on the list.
2. **A feedback report put on hold twice.** In between, the report went back to the queue without
   a recorded time, so the second "hold" looked like a decision about a report that wasn't there.
3. **Finished improvement items counted as abandoned.** Once a finished item is moved to the
   archive, the tally recorded it as "left without being done". On Echo, 14 days of rows showed
   zero completions.

## What changes

- Archived improvement items are now read for their opening as well as their closing. A finished
  one counts as done, and a cancelled one counts as cancelled.
- For a queue whose owner doesn't timestamp returns, such as feedback sorting, a decision about a
  report that wasn't open now counts as "it came back, then was decided". The hour is marked as
  partly inferred, the same way other untimestamped returns already are.

Nothing else changes: not the verdicts, the switches, the bars, or anything the agent sends.

## Why it matters

The pile's verdict becomes honest: finished work shows as finished, and short-lived items stop
turning hours into "unknown". It is also the step that has to land before queue pace is turned on
for every agent, so that a normal agent's owner never sees these mistakes.

## How to undo it

Revert the change. No stored data changes shape, and old rows stay as they were.

## What to decide

Nothing for the owner.
