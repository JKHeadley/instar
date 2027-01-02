# An agent is asked how long its work will take and sees how long it took before

## What Changed

The first letter or notice of an order asks once for the minutes of work and shows a line of calendar history beside the question. The answer can ride on a letter the agent sends anyway. The server records by itself when an order reached a session, apart from the start of work.

## What to Tell Your User

Your agent is now asked how long a piece of work will take it, and it sees how long such orders took before. Nothing changes in what it sends you, and there is nothing to set.

## Summary of New Capabilities

An agent is asked for its estimate when work is handed to it and sees its own calendar history beside the question. GET /projections/calibration?short=1 gives the same line before a promise is made, and POST /commitments accepts estimateMinutes.

## Evidence

Without the change, the letter does not ask, no history line exists, no receipt is kept, minutes on a progress letter are lost, a promise drops its estimate and the calibration page has no group for promises. Invented orders cover one case, two kinds of order in one conversation, ten cases with a few long ones, a machine that cannot be read, a letter that waits in a queue, a second letter for the same order, a delivery on another machine and a restart. The server test starts the real routes and reads the short history and the promise group.
