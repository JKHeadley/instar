# An agent with an open run or a promise that falls due does not sleep through it

## What Changed

An open longer run keeps the agent awake until its end time is known to have passed. The next promised update and the next reminder count like a scheduled job: the agent stays awake if they are close, and otherwise wakes before them. While an update is being sent or tried again, the agent does not sleep. An update put off because of quiet hours is taken up again after a restart.

## What to Tell Your User

If you let an idle agent sleep, it no longer sleeps while a longer run is open, and it wakes up for updates and reminders it has promised. Sleeping stays off unless it is switched on.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read in the program on 26 December 2026: the sleep check received no information about open runs, promised updates or reminders. No agent has slept in real use, so there is no count of missed ones. With a clock that the test moves: an open run keeps the agent awake, an ended one does not, and one with an unreadable start does. The earliest of job, update and reminder decides. Posted, closed or foreign reminders are left out. A pending send keeps the agent awake until it is finished. The reminder case uses the real posting part with a made-up receiver. After a restart a quiet-hours update is taken up, asks about quiet hours again before anything is sent, and three other kinds of silence stay as they are. No agent was put to sleep for this.
