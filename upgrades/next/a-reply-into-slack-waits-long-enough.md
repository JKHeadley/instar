# A reply into Slack waits as long as the server works on it

## What Changed

A reply into Slack is no longer called uncertain only because the script stopped waiting too early.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report of 21 December 2026: two replies ended after 35 seconds as uncertain, and the message appeared in Slack later. New tests: the script hands the longer wait to the program that sends; the script of today is known and is replaced at the update, while a script the owner has changed stays as it is. Two cases fail on the code of today. No test waits for the time itself.
