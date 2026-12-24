# The health check and the feedback drain run as scripts on every agent

## What Changed

The health check every five minutes and the feedback step every half hour now run as small scripts instead of model sessions. With default settings that is up to 336 fewer sessions a day.

## What to Tell Your User

You will hear less often from the health check: serious problems, such as a nearly full disk, are still sent to you at once, while smaller ones first appear as a quiet item and become a message only if they last six hours or keep coming back. Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one agent the health check already runs as a script. A model session for it took 22 seconds and 2 model calls (median of 162 runs), up to 288 times a day.
