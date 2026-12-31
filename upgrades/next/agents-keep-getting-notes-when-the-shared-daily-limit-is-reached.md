# Agents keep getting notes of their recent work when a shared daily limit is reached

## What Changed

Notes of recent work are written all day, whatever other background work has used up.

## What to Tell Your User

Nothing to do. Your agents keep getting notes of their recent work, also late in the day.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the computer where it was seen the last note was written shortly before 23:00 Pacific on 30 December 2026 and the next one after the restart at 09:15. Pieces of conversation that waited for their summary in between name the reason themselves: the background work would have cut into the share kept for a person. Other work with the same small model went on all night, so the model itself was available. A unit case sends more notes than the shared sum allows: without the change the first one too many is refused, with it none is. The same case shows that a caller without its own limit still stops, and that a person's requests keep their whole share. An end-to-end case uses up the shared sum first and then shortens a conversation: its summary is written. With the notes' own token limit used up it waits, as before.
