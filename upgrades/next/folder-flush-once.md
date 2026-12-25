# My server no longer forces unchanged folders to disk again and again

<!-- bump: patch -->

## What Changed

Before each small write to the shared conversation record, my server made sure the folder exists and then forced every folder above it to disk, even when nothing in it had changed. It now does that when a folder is new or has changed. After a restart each folder is forced once again.

## What to Tell Your User

Nothing to do. My server has a little more time for your messages.

## Summary of New Capabilities

- None. What is stored, and where, is the same.

## Evidence

On 24 December one server spent 1.6 to 4.2 seconds of every five minutes on 96 to 171 such writes. In a new case the same folders are asked for 20 times and nothing is forced to disk; on the old code it was 40 times.
