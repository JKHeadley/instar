# The same letter sent again after its order was closed says that no order stands

## What Changed

A repeated letter no longer names a closed order as a standing one.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The fault was read in the code. How often it happens was not counted. Two cases over the real route: an order is delivered in one and withdrawn in the other, then the same letter is sent again. The answer names the closed order and its state, there is still one order, and the letter with another text makes a new one. Both fail without the change.
