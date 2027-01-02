# A project with recent work says so first even after restarts stop

## What Changed

On the Work page and phone Work read, a project parked by an automatic restart limit now keeps direct or recorded pauses and finished states first, shows "Waiting on you" (with its reason when the project itself waits) for any open owner decision, and otherwise leads with "Last work · yesterday" or today's local time when verified work is less than a day old and the latest check is readable. The row sorts by its displayed state, keeps `stopped` intact behind the tap, does not claim a live chat session, and keeps paused projects from asking for the owner in Chats unless a waiting card belongs to them.

## What to Tell Your User

Projects that hit an automatic restart limit now show when work last happened, or "Waiting on you" if a decision is needed, instead of asking you to look at our retry limit. You can still see why automatic restarts stopped inside the project details, a paused project asks nothing in Chats unless a card is waiting on you, and after a day without work the old line returns.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, the planned cases in planned-red.txt fail on these behaviours: the real server Work read keeps the weekly restart-limit headline despite fresh progress while keeping an owner-waiting project out of the working group in the Inbox response; the paired owner phone gets a stopped state alongside fresh tool-based session work while a second reader must see neither the project nor the work; a parked project with recent work sorts ahead of a stalled project instead of after it and omits the work day or time; and a parked verdict hides open owner decisions or leaves a recorded pause asking for the owner in Chats. Run on a Mac mini joined with main on 1 January 2027: 33 of 37 cases pass and exactly the four planned ones fail. The planned unit, console, integration, and end-to-end cases use invented projects (painting pots, building beds, shaping clay, baking bread) to cover both restart limits, the one-day cutoff, missing, invalid, and future timestamps, message-only activity, unreadable checks, every owner-decision path and its reason, direct and recorded pauses (with and without waiting cards), completion, sorting after stalled rows, keeping an open failing check on the older stopped-row console fixtures, and keeping the project out of a second reader's response after cache fill. Run on Linux joined with main on 1 January 2027: 118 test files, no failing case.
