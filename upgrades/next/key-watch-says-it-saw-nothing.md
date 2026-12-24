# The watch over machine keys says so when it could compare nothing

## What Changed

An agent on several machines compares every two minutes which keys its machines hold for each other. If it can read no other machine, nothing is compared. The status of this watch now says so, with the number of machines it should have read.

## What to Tell Your User

If you ask whether the check of your machines' keys works, your agent can now tell you when it has not been able to compare anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one machine 720 of 720 checks in 24 hours had read only that machine itself, and the status said nothing about it. Tests cover a check that read no other machine, one that did, an agent with a single machine, and the time before the first check.
