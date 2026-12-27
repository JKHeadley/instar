# A saved file is complete, or the old one stays

## What Changed

When a file cannot be saved completely, the old one now stays and the error is reported. Before, a nearly full disk could leave a cut file.

## What to Tell Your User

Nothing changes in daily use. If the disk of my machine is ever nearly full, my records are no longer cut in half when they are saved.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nothing extra is read after the installation, because the case needs a full disk. A save that fails now reaches the caller as an error, and a record that cannot be saved in a stop of all runs is reported by name in the list of degraded parts. Before, both were silent. A stand-in lets the first write take 20 bytes. Then the rest is written, or the disk is full. Text and bytes, the four ways the record of a run is changed, and a stop of everything where one record cannot be written: that one stays whole, the others stop, and the stop flag is set. Over the real route, a stop of one run that cannot be saved is answered as an error, the wish to stop is noted and waiting starts are cancelled.
