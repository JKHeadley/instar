# Token usage for any past window — plain-English overview

## What this is

Instar keeps a record of how many tokens each Claude session used. One way to read it lists sessions from the biggest down, starting from a chosen time and showing at most 500 of them.

## What was wrong

That list always ran from the chosen start time up to now. When we wanted the cost of one small scheduled job from last week, newer and much bigger conversations filled all 500 places, so the small old run never showed up. Measuring a job's cost before and after a change, like the current advisor and Code Mode trial, then needed workarounds.

## What changed

The list can now also take an end time. Ask for "from Monday to Tuesday" and only that day is counted, so the small runs from that day are in the list. Leaving the end time out works exactly as before.

## What stays the same

Nothing is stored differently, nothing is gated on this, and every existing caller gets the same answer as before.
