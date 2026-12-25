# The check whether a session is alive starts tmux once

## What Changed

To find out whether a session is alive, the server asked tmux twice: does the session exist, and what runs in it. The second answer already proves the first, because tmux fills one of its fields only for a session that exists. The first question is now asked only when that field is empty or no answer came.

## What to Tell Your User

I answer a little more evenly when many of my sessions are open.

## Summary of New Capabilities

None. The same check with half the program starts.

## Evidence

On 24 December 2026 one machine ran the blocking form of this check about 150 times in five minutes, so 150 of its 648 blocking "does it exist" questions belong to it. The form that does not block saves the same second start.
