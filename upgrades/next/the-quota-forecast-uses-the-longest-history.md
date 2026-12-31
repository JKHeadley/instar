# The quota forecast uses the computer that knows an account longest

## What Changed

The weekly quota forecast takes its numbers from the computer with the longest history of an account, as long as its reading is as fresh and of the same week. A computer that has just begun to read an account no longer hides the forecast.

## What to Tell Your User

If your agent runs on several computers, the forecast for an account no longer disappears because a new computer read it last.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The cases use invented accounts and readings. After the installation the ordering session looks whether each account with days of readings has a forecast, and whether the daily row of figures is filled. Two cases fail without the change: ten new readings no longer hide a forecast that a long history supports, in either order of arrival; and three histories that lie less than an hour apart, one after the other, give the same choice in all six orders. A third case guards the rule itself: after an early reset the newest reading counts, however long the old week had been read.
