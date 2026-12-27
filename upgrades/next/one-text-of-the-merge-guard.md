# The guard against unsafe merges has one text for new and for updated agents

## What Changed

Installation and update insert one shared text of the guard against unsafe merges instead of two copies.

## What to Tell Your User

Nothing to do. The guard refuses and allows the same commands as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The two removed copies and the shared text were compared line by line and are the same. A real installation and a real update wrote the guard before and after the change: both files have the same size, the same rights and the same checksum as before. Two tests share one helper that builds the guard of a new installation as the program does, with all inserted parts; one of them only searched the source text before. Limit: the tests build both files from the program text; that the two real installers write the same bytes is shown by the separate comparison named above. There is no failing run before the change, because it is a removal.
