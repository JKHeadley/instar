# The command guard asks once instead of thirty times

## What Changed

The safety check that runs before each of your agent's shell commands now needs clearly less computing time for ordinary commands. It refuses and allows the same commands as before.

## What to Tell Your User

Nothing to do. The update brings the new text of the check by itself.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the processor time of the installed guard is measured once more for the same five ordinary commands. It should be at least a quarter lower than before. Processor time for one ordinary command, measured on 26 December 2026: from about 116 to 71 milliseconds in the texts for new agents and for updates, from about 120 to 60 in the setup template. All of it was measured and compared on macOS only. The old and the new text of all three writers got the same commands: every command of the existing tables, and invented near misses with other letter case, more lines, damaged characters and great length. Exit code, both outputs and the refusal log were compared. The new tests hold the conditions for a skip: each list is asked once, what only the further check sees is still refused, a pattern added to a list is asked too, and a failed search or a failed input leaves the decision to the loop.
