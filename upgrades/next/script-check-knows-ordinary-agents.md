# The daily script check knows ordinary agents

## What Changed

The daily check of the job scripts raised a high alert on ordinary agents because it expected the feedback script to fail where that script rightly skips. It now expects what the script promises for the kind of agent it runs on.

## What to Tell Your User

A daily false alarm about the feedback script no longer appears. If you saw it, nothing was wrong.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Three reports (ab2b6af6, 5575b1b9 and 127b51f5), received on 22 December 2026 at 05:06 and 18:03 and on 23 December at 16:03 Pacific. Seven new cases cover both kinds of agent: the right outcome passes, while a wrong skip reason, a failure on an ordinary agent, a skip on a development agent and a false success still raise the alert.
