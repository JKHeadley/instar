# A sorting run in which nobody has agreed is an empty run, not a failure

## What Changed

A sorting run that finds no report with an agreement ends as an empty run. It no longer counts as a failure and rings nobody. The note of the run still says why nothing was read.

## What to Tell Your User

If your agent sorts reports and nobody has agreed to have theirs read, you no longer get an alarm about it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before this change the new case fails, because the run ends as degraded. The new case runs the real service over groups nobody agreed to. No model is asked, the run ends as empty, and the saved run says why. In the same case one group whose source is missing makes the run a failure, alone or among others.
