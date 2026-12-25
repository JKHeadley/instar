# An activity note that succeeds on the second try is kept

## What Changed

When the summary of a piece of session activity failed and its second try succeeded, the result was thrown away. The second try now saves the same note as the first one would have, with the time of the activity and not the time of the try.

## What to Tell Your User

Your agent now keeps notes about its work that it used to lose when the first try to write them failed.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report (a82f5322) of 25 December 2026. The new tests let the first try fail and the second succeed after a restart: the note is there exactly once, with the right window, topic and names. A crash between saving and tidying up pays for no second call. An old waiting item stays untouched and costs nothing.
