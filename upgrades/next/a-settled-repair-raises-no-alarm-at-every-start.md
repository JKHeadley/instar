# A settled repair no longer raises the same alarm at every start

## What Changed

A self-repair that was given up while its restart was still open raised a high notice at every later server start, although the settings had long been healthy. The open restart is now settled once, and no further notice is raised.

## What to Tell Your User

If you kept getting the notice "Feedback defaults self-heal needs attention", it stops after the update and one restart. Nothing was wrong with your settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Fifty-three notices between 18 and 25 December 2026 on one agent, and the saved record of 26 November that explains them. The new test plays the whole story with both kinds of store: a late restart, one notice, a start with the fault still there, a healthy start, and a later start that stays quiet.
