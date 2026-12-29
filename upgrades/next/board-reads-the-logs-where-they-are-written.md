# The maturation board reads six logs where they are written

## What Changed

For eleven entries the board counts the rows that are there, instead of saying that there are none.

## What to Tell Your User

Your agent keeps a list of new features and checks in its own logs whether each one works. For some of them it looked in the wrong folder and found nothing. It now looks in the right one. You need to do nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The board opens the same number of files as before, only in the right place. Nothing runs more often. Two cases fail without the change. One goes through the source, collects the places in which logs are written, and names every entry of the list that looks for the same file elsewhere. Without the change it names five of the six files. The sixth is held by the older case of its own feature, which now expects the right folder.
