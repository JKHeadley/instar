# A request with a checked proof closes the same night

## What Changed

The nightly look takes requests with a valid checked proof first, also when the share for old requests is used up. Its result has a new number, `notReached`: how many requests the look did not reach, closed ones that are only looked at again included. Zero means that all were looked at.

## What to Tell Your User

A request of yours that is finished and checked leaves the open list the same night, also when many old requests are waiting.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The two listed cases show this before the merge. In addition, the session that ordered it compares the checked proofs with the request record on the morning after the installation: no checked request is left that the look did not reach. Two cases fail without the change. In the first, the share is used up: a finished, a replaced and an expired request with checked proofs close before the first judgment, and one old request without a proof waits and is counted. In the second, a proof about a screen nobody has used yet closes nothing, asks for no judgment, and is counted as not reached.
