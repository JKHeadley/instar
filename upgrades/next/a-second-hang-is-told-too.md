# A session that hangs a second time is reported again

## What Changed

The silence watcher reports a second hang of the same session.

## What to Tell Your User

Nothing to do. If a session hangs again after it had recovered, you now hear of it again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted in the records of the watcher: sessions do go quiet a second time after a notice. That is an upper limit, not a count of missed hangs, because the records do not say how many of them were real. Three cases with the real watcher: a second hang is reported, both when the work in between was seen by a check and when it was not; a session that worked on and then rests gets no second notice; the same hang is never reported twice, however long it lasts. The first two fail without the change.
