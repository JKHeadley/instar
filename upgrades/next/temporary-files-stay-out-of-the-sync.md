# Temporary files stay out of the synchronisation between computers

## What Changed

Files your agent keeps only for a moment are no longer copied between your computers.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the affected computer is read at its next longer start: the size of unfinished Git files before and after, and how long the first synchronisation takes. A new folder for temporary files and a changed file inside it are both left out, while a note beside the folder, whose name begins the same way, is still handed over. The case uses the real list and not a stand-in.
