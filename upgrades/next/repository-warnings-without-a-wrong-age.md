# The warnings about repositories no longer name an age, and long paths stay inside the card

## What Changed

The two warnings about work that exists on one machine only no longer say how old it is. On the page Repositories a long folder path now breaks inside its card.

## What to Tell Your User

If a warning about a repository once named an age that made no sense: that part is gone. The warning itself is as serious as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The page was opened with made-up repositories at 390 and 1280 pixels, before and after. Before, three texts at 390 pixels were wider than their box; after, none. The page itself is not wider than the screen in either. A test gives the same warning a commit of three days ago and one with a fixed date from 2001: both sentences are now equal and name no age, and the answer of the server still holds the date. The style is shown by pictures, not by a test: a test without a browser cannot measure where a line breaks.
