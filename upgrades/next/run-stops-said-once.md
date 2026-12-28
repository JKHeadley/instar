# An autonomous run says once that it stopped, and nothing without news

## What Changed

While an agent works for a long time by itself, you no longer get automatic lines that only say it is alive, paused or back. If the work stops and does not go on by itself, you are told once.

## What to Tell Your User

When you see a message that the work has stopped, it is true and new. Write anything in that conversation and the agent goes on.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: how many messages the server writes by itself into conversations of autonomous runs on a day, two days after the installation, next to the number before it. A run that really stopped must be there exactly once. With a clock in the test, minute by minute: a run whose session is gone is told once after a restart had ten minutes, or forty while a restart is still being tried, and not again hours later or after a restart of the server. It is told a second time only after it was alive in between. A working run, a pause somebody asked for, a run on another machine and a run that was ended bring no message. Four runs that stop together are one message, three are one each. A message that was lost does not count as told and is sent at the next look, tried with the real notice part for one run and for several. Through the whole server the check starts by itself, and an owner's setting is obeyed without a restart. An update removes exactly the block that older versions wrote themselves and leaves every other block alone.
