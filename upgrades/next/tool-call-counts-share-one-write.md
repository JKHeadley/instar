# Counting tool calls no longer makes the server wait for the disk

## What Changed

Counts change in memory and share one write a minute. The writing happens beside the server.

## What to Tell Your User

Your agent no longer writes a file for every single step its sessions take, so the server has more time to answer. When it is time to look back on the work is decided as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A regression test makes 200 tool calls and counts the writes that hold the server up. The expected count is zero, with one write in the background. In a trial with 200 tool calls, the earlier version made 200 writes that held the server up. The new version made none, and one in the background.
