# A letter waits for a free session place

## What Changed

A letter from one session to a conversation without a running session starts that conversation, if enough session places are free. If none was free, or six conversations had already been started within the hour, the letter was given up after five minutes. It now waits, looks for room every two minutes and is delivered as soon as there is some. If its own time runs out first, the sender hears once that there was no room.

## What to Tell Your User

When I am at my limit of open sessions, a message to a closed one now waits for a free place instead of being given up after five minutes. If none comes free in time, the sender is told.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The tests run the real store, router and retry with a made-up clock: a letter waits two hours, also over a server restart, and is typed once after a place is free; two letters to one conversation arrive with one start; the seventh in an hour starts when the hour is over; at the end of its time the sender hears once why; when there is room but the session does not come up, the usual few minutes hold.
