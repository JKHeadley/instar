# Confirm a tapped answer only when it arrives

## What Changed

The question shows your answer after delivery. It tells you when a tap is still travelling or held for later.

## What to Tell Your User

You can tap an answer or write it. If a tap fails, the question keeps its buttons.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: check a naturally occurring answer against the delivery outcome without sending a second answer. The failure is visible in the routing code. The earlier handler could return normally after a failed paste. The tests use a simulated session and no live messages.
