# The request check counts what is on a page

## What Changed

The record of what a person asked for reads three pages before it says how a request stands: the Needs-you list, the projects and the Work Board. It counted every list on a page, also the list of sources, and did not look into the columns of the board. It now counts only the entries, says "at least" when a page shows a part, and calls a page without its list not read.

## What to Tell Your User

The list of your open requests no longer mistakes an empty page for a full one, or a full board for an empty one.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The unit tests give the reader the shape of the real pages: only the entries are counted, a page without its list is not measured, and a page that is cut short gives a minimum. Two end-to-end tests ask the real server: one reads the Needs-you list and the projects, the other finds a real card on the Work Board. They fail if a page no longer carries its list.
