# A project without progress checks shows its recorded purpose, and finished cards of closed projects leave the loose ones

## What Changed

On the Work page an opened project without a done list now shows the purpose that is written in its record. A finished card of a project that is no longer listed, because it was closed or paused, no longer stands under Cards in no project; the board keeps it under Done. An open card of such a project stays where it is.

## What to Tell Your User

Open a project on the Work page to read what it is for, also when nothing checks its progress. When you close a project, its finished cards go with it; anything still open stays in sight.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tests with invented projects: a recorded purpose with a target on a second line is shown as written; a paused record or a blank text adds none; a record without a purpose stays empty. A finished card of a project that is not listed is left out, an open one and a loose finished one stay, and nothing is left out while the tracked projects cannot be read. Through the running server a topic with two records shows its purpose once.
