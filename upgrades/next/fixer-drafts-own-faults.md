# The fixer hands in repairs of our own faults as drafts and asks the owner nothing

## What Changed

Repairs of faults in our own code are handed in as drafts and land with the other changes. The fixer never merges them and does not ask the owner about them. It starts no work from reports until it can ask for the permission of their senders.

## What to Tell Your User

Nothing to announce. If somebody asks: repairs of our own faults go through the usual review of changes, and the owner is not asked about each one.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before this change, the new cases see an ordinary pull request, a merge order, lines and notices for the owner, a next repair that waits, and a landed draft that is held as refused. New cases follow a repair from the draft to its release without a question to the owner. They cover a draft that was closed after landing in another pull request, one that was closed without landing, a next repair beside an open draft, a failed repair and an unknown publication. One uses a real repository to find the landing. Others check the call to GitHub and the refused start from reports.
