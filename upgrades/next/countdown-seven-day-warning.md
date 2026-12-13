<!-- bump: patch -->
## What Changed
The standards countdown check (scripts/lint-documented-only-countdown.mjs) now prints one warning line when any documented-only or sub-obligation countdown expires within seven days, naming each date and how many countdowns fall on it. Its JSON report carries the same list as `dueSoon`. The small helper that picks them out lives in scripts/lib/countdown-due-soon.mjs and has its own unit test.

## Why
The check fails every commit and pull request from the day after a countdown date, and before this it said nothing beforehand. On 27 November one expired date stopped every commit for two hours. 43 countdowns currently share 21 December.

## What Stays the Same
When the check fails is unchanged: only an expired, unparseable or missing countdown fails it. The warning never changes the exit code.

## What to Tell Your User
Nothing needs telling. Developers see a warning line a week before a standards countdown would start failing commits.

## Summary of New Capabilities
A seven-day warning in the countdown check, and a `dueSoon` list in its JSON report.

## Evidence
tests/unit/countdown-due-soon.test.ts covers the seven-day window (inclusive of today and of the seventh day), expired and unparseable dates, a year boundary, the warning text, and that the check's JSON report carries `dueSoon` equal to the helper's result.
