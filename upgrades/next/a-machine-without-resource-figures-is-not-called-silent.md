# A machine without resource figures is not called silent

## What Changed

The Machines page no longer says "Not answering" about a machine that answers but could not say how much it is using. It says "Resource use: Figures unavailable".

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on 27 December 2026 with the real page and the real summary of the server, before and after, with invented machines, and in Chrome at two sizes. No time was measured. A new case shows five invented machines that all answer: one whose figures could not be read, one that does not record them, one without a reading yet, one with an old reading and one with a fresh one. Each line is compared word for word, only the fresh one says "Using", and neither the page nor the sheet says "not answering". Two existing cases ask for the new phrase. On the state before, these three fail. The routes themselves are covered from end to end by tests/e2e/mobile-native-capacity-screens-alive.test.ts, which is run with this change; the older marker in mobileCapacityRoutes.ts that speaks of a comment-only change belongs to an earlier one. The live dashboard and a real phone have not been looked at with this change; one look at the live Machines page follows after the installation.
