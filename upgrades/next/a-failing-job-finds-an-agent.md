# A failing job finds an agent

## What Changed

A job that keeps failing now reaches a session of its agent, also when neither the job nor the settings name one: the scheduler picks one that is running and may take it. The message comes once per outage, as before.

## What to Tell Your User

When a scheduled job of mine keeps failing, one of my running sessions now hears about it and looks after the repair, even if I had not named one.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Four cases fail on the old code and pass with the change: a job without an owner reaches one running session, and only once, also after a restart; a named session that is stopped is passed over for the one in the settings; with no session running a warning is written and it is tried again; and on the real server the outage stays under Health after the message was accepted.
