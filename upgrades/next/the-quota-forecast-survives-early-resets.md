# The quota forecast keeps working after several early resets

## What Changed

The weekly quota forecast keeps working when a provider resets a weekly limit early several times. Each early reset starts a new stretch of readings, and the forecast goes on from the last one.

## What to Tell Your User

The forecast for an account no longer disappears after several early resets of its weekly limit.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The case uses invented readings. Before the change was written, the same lines were also tried on the real saved readings of all affected accounts: without them every week was judged to be creeping, with them none, and each forecast began at the last early reset. To be looked at after the installation: the ordering session looks whether each account that had several early resets has a forecast again. One case fails without the change: five early resets, each with a drop and a later end of the week, keep a forecast that begins at the last reset. The older case for a week's end that creeps without a drop is unchanged and still gives no forecast.
