# Notes added to the memory file survive the next export

## What Changed

Every six hours a built-in job writes the agent's `MEMORY.md` anew from its memory database. It replaced the whole file without looking at it, so a lesson that a job or a session had added at the end was deleted. The export now keeps everything below the part it generates, and it keeps a file that was written by hand from the start.

## What to Tell Your User

If your agent writes a lesson into its memory file, the lesson now stays there. Before, it could be gone a few hours later.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 the 06:08 export removed all 145 lines that stood below the generated part of one agent's file. Those lines were pointers to notes with files of their own, so no content was lost that day; a hand-written line would have gone the same way. New tests append a lesson, export three times and find it once.
