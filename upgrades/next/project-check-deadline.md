# The Work page shows when an automatic project check is due

## What Changed

The Work page counts inspections when showing the next automatic check. It identifies a check that is due now or overdue.

## What to Tell Your User

You do not need to act on an overdue automatic check. A separate request for your input still appears on the project.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On December 29, 2026, a project summary showed a deadline earlier than the inspection it displayed. The page model also described a past deadline as the next check. The tests compare waiting and stalled projects across views, check the deadline boundary and cover a pause and an explicit request. The pictures show an invented project at a fixed time. The wiring test checks all 17 uses of the timing calculation, including three uses of the shared configuration.
