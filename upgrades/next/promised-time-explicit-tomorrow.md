<!-- bump: patch -->

## What Changed

A deadline that says "tomorrow" now reaches the end of the next local calendar day. Before this change, every clock deadline was read only up to 36 hours ahead, so "by 11:59 PM tomorrow" written in the morning was about 45 hours out and was dropped. Neither a promised update nor a promised completion time was recorded. A plain clock time ("by 5 PM") keeps the 36-hour limit, and a weekday ("by Friday at 5 PM") keeps its one-week limit. The end of tomorrow is measured in the agent's time zone, so a 23-hour or 25-hour day around a daylight-saving change is counted correctly.

## What to Tell Your User

When you or one of my conversations sets a deadline for "tomorrow" in the morning, for example "by 11:59 PM tomorrow", I now keep track of it. Before, a deadline that far out was quietly ignored, so I would not follow up on it.

## Summary of New Capabilities

- Deadlines written as "tomorrow" are tracked up to the end of the next day in the agent's time zone, for both promised updates and promised completion times.

## Evidence

- `tests/unit/promised-update-detector.test.ts`, "an explicit tomorrow reaches the end of the next local day": 11:59 PM tomorrow said at 3 AM (about 45 hours), the 2026-11-01 fall-back day (48 hours 59 minutes), the unchanged 36-hour and one-week limits, and a past hour on the named day.
- Found while testing Orders Come Back: a morning hand-off saying "by 11:59 PM tomorrow" recorded no order (CMT-2833).
