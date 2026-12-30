# The server keeps answering while the disk confirms its journal

## What Changed

Your agent keeps answering while a busy disk confirms its journal, instead of standing still for up to several seconds.

## What to Tell Your User

When your disk was busy, your agent could stop answering for a few seconds. One cause of that is repaired: it now keeps answering while the disk catches up.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On a running installation the slow steps of the server were recorded with their length and place. By night the wait for the disk in the journal was the largest single one, with pauses of up to several seconds.
