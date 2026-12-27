# A job that is switched on again is not shown as late

## What Changed

A job you switch on again is no longer shown as late.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the next job that somebody switches on again is looked at on the page and in the app: it is not called late. No job is switched for it. The real scheduler was used with an invented job file and invented records. Off and then on: the next regular time. On, off, a restart, then on: the same. A restart, a change while the server is off, another job switched on, a job for another machine: the old time stays. A job that never ran here gets no saved time. A record that cannot be saved does not stop the job from being switched on. The page and the app were asked through the real route. Tried by hand on the old and the new code in seven orders of steps.
