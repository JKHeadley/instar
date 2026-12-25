# A machine can be updated to one named release

## What Changed

The update request installed whatever npm calls the newest release. It now also takes one release number and installs exactly that one, with the same installer, the same holds and the same restart. A machine that runs tests for another one keeps its own stricter request, which holds it on the version of the machine that leads.

## What to Tell Your User

If a certain version of me is needed on one of your computers, I can install exactly that one myself. Until now I could only take the newest.

## Summary of New Capabilities

- `POST /updates/apply` accepts an optional `version`, from the machine itself only.

## Evidence

On 24 December 2026, npm's pointer to the newest release stood on 1.3.2468 while 1.3.2471 was already published and wanted. From 15:50 to 16:23 PT one machine could not take it in the ordinary way and was updated with a script written by hand.
