<!-- bump: patch -->
## What Changed
When a test machine keeps dropping in and out of the test line, or the lead machine's own version keeps changing, automatic repair no longer stops to wait for a person. The test line records the trip, keeps repairing at its usual spacing, and tells you afterwards, at most once a day.

## Why
Machines must repair themselves at once for easy fixes. A repair that waited for a person's tap left a test machine out of the line until someone noticed.

## What Stays the Same
Repairs still back off as before: one hour, then four hours, then daily. A repair that has failed the same way twice still stops, because retrying it cannot succeed, and the dashboard's "Restart repair" button remains for that case.

## What to Tell Your User
You will no longer be asked to tap a button so a test machine keeps repairing itself. You may see one note a day saying a machine was flapping and repairs carried on.

## Summary of New Capabilities
The Line Steward acknowledges its own flapping and lead-unstable trips for 24 hours and keeps repairing (tell-after). The Machines page no longer shows an "about to stop" card.

## Evidence
Unit tests in tests/unit/line-steward-lead.test.ts cover both trip kinds (the ack is written, the breaker is cleared, one notice is sent) and once-a-day notices. Console tests cover the card showing only a stopped repair. Screenshots of the Machines page before and after are in upgrades/side-effects/shots/.
