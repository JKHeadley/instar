# The log says what a whole server freeze was made of

## What Changed

When the server's main thread stands still for a second or more, one log line named the single longest step in that time. If the freeze was made of many short steps, or of waiting for programs the server had started, the line named a step that explained almost nothing. The same line now also says, for the frozen stretch and up to a tenth of a second before it, how long the thread computed and which three names took the most time together, with how often each ran. The last 50 freezes on the health page carry the same text.

## What to Tell Your User

Nothing changes in how you use me. When I am slow, I can find the reason sooner.

## Summary of New Capabilities

None. This is a correction of an existing log line.

## Evidence

On 24 December 2026, between 06:08 and 10:00 PT, one agent's server froze 129 times, 262 seconds in all. In 115 of them, 231 seconds, the step named in the line filled less than half of the freeze. The longest took 26.5 seconds and named a step of 36 milliseconds.
