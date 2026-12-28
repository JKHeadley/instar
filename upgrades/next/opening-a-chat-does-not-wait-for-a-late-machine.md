# Opening a chat no longer waits two seconds for a machine that answers late

## What Changed

Opening a Telegram chat no longer stands still for two seconds each time one of your machines is slow to answer.

## What to Tell Your User

Nothing to do. When one of your computers is slow, its newest message can appear a moment after the chat has opened.

## Summary of New Capabilities

None. This is a correction.

## Evidence

No new work. Nothing is asked more often than before. Two new cases fail without the change. A machine that always answers after 2.1 seconds is read eight times, twenty seconds apart: only the first read waits, and what came late is in the next read. A chat that was not open before waits 0.4 seconds for such a machine. One answer in time, and it is waited for as before. Over real routes: a machine that answered last time and is late now holds the page up for half a second, is named as still answering, and not as asleep.
