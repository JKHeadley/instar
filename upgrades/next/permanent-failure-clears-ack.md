<!-- bump: patch -->
## What Changed
When a test machine's repair fails the same way twice and repair stops, it now stops at once, even if someone (or the test line itself) acknowledged that machine earlier the same day.

## Why
Before, an acknowledgement from earlier in the day stayed in force after the stop. The machine could try once more, and the dashboard could hide the "repair is stopped" card for up to a day.

## What Stays the Same
Tapping "Restart repair" on the dashboard still starts repair again. Every other repair rule, spacing and notice is unchanged.

## What to Tell Your User
Nothing new to do. If a test machine's repair truly cannot succeed, the dashboard shows it straight away.

## Summary of New Capabilities
A permanent repair failure clears any acknowledgement in force for that machine, so the stop holds and is shown at once.

## Evidence
A unit test in tests/unit/line-steward-lead.test.ts acknowledges a machine, records four failed repairs ending at the daily rung, and checks that the breaker is set, both acknowledgements are gone, the peer reads not-acked, and a fresh acknowledgement still restarts repair.
