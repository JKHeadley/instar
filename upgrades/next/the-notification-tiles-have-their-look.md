# The tiles on the Notifications page have their look

## What Changed

On the Notifications page the numbers stand over their labels, and the buttons look like the rest of the dashboard.

## What to Tell Your User

Nothing to do. The page works as before and is easier to read.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped page with the old and the new style file in Chrome on 25 December 2026, made-up notices, at 320, 390 and 1280 pixels. Number and label: before on one line with no space between them; after, the label 4 pixels under the number. Two tiles: side by side at 390 and 1280, under each other at 320. A number of 14 digits wraps inside its tile. Height of a tile: 29 pixels before, 80 after. "Older notices" touched the card above it; now 12 pixels lie between them. The outline for the keyboard shows on every tile and button, before and after. A tile that stands alone was tried together with the waiting change 1122, which makes that possible. The page is drawn by dashboard/console/console.js:878. Three cases with the real page and the real style file. Two fail without the change: number and label under each other with tiles that may wrap, and the look of "Mark read" with its 44 pixels. One passes before and after: the same names outside this page are not touched. A test like this has no positions; those were measured in Chrome.
