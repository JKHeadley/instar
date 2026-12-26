# Links to facts saved before a compaction lead to their files

## What Changed

When facts are saved before a compaction, each new link in the memory index carries the exact name of the file that was written. A fact whose file could not be written gets no link, and if none could be written the index stays as it was.

## What to Tell Your User

Links to facts that the agent saved before a compaction now lead to the files.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, in a real memory index: links with a star in the name; none of them exists as written, and each matches a saved file when the star is read as a pattern. Four new cases with made-up facts and a made-up folder. Two facts and a clock that moves on between them: each link leads to the file with its own fact. One file that cannot be written: one link only, to the other file. No file can be written: the index is the same byte for byte. These three are planned to fail without the change. The fourth is a control: without an index none is created and both facts are saved.
