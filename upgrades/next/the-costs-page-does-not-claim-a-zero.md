# The Costs page no longer claims a zero it cannot know

## What Changed

When the Costs page has no price for some of the tokens and the sum is 0 dollars, the headline now says "No pay-per-use cost recorded" instead of "No pay-per-use cost".

## What to Tell Your User

If the Costs page says "recorded", some use has no price on file. The line under it says how much. It does not mean that you were charged.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted on 25 December 2026 with the real page in Chrome against a running server, read only: before, "No pay-per-use cost this week on this machine."; after, with the same data, "No pay-per-use cost recorded this week on this machine." Two old cases expected the wrong words for exactly this state and now expect the right ones; without the change they fail. A new case holds what must not move: a known zero, and a priced total that also contains tokens without a price; it passes before and after.
