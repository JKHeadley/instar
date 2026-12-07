# "Tomorrow" means the whole of tomorrow: plain-language overview

## The problem in one breath

The agent reads deadlines out of messages, such as "I'll send it by 5 PM" or "done by noon tomorrow", so it can follow up when a deadline passes. It only looked 36 hours ahead. A message sent at 3 AM that says "by 11:59 PM tomorrow" is about 45 hours away, so the agent decided it was not a real deadline and ignored it. Testing the new Orders feature found this: a morning hand-off with that exact wording recorded nothing.

## What already exists

One reader turns text into a deadline. It serves two callers: the promised-update reminder ("next update by 7 PM") and the promised-completion check on commitments ("done by noon"). The reader already understands "tomorrow", weekdays and plain clock times. It already caps a plain clock time at 36 hours and a weekday at one week, so a stray date in a sentence cannot become a far-off deadline.

## What this adds

When a sentence says "tomorrow", the reader now accepts any time up to the end of tomorrow, in the agent's own time zone. Nothing else changes.

## The new pieces

There is one changed line of arithmetic: the limit for "tomorrow" is "midnight at the end of tomorrow, minus now" instead of a flat 36 hours. The date and time math already used the time zone, so a day that is 23 or 25 hours long, around a clock change, is measured correctly.

## The safeguards

- A plain clock time with no day named still stops at 36 hours.
- A weekday still stops at one week.
- A time on the named day that has already passed is still refused, rather than being moved to another day.
- Tests cover both sides: a deadline 45 hours out that is now accepted, the 25-hour fall-back day in November, and the unchanged limits.

## What ships when

Everything ships at once, in one small change, on every agent. There is no setting and no switch, because this fixes a reading mistake rather than adding a feature.

## What you actually need to decide

Nothing. This is a fix the agent approves for itself.
