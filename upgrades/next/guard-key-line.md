# The command guard no longer refuses a note beside the key read

<!-- bump: patch -->

## What Changed

The command guard refuses a command that names `gh` and also holds a `$( )`, because a merge could be hidden in it. The line that `CLAUDE.md` gives every session to read its own server key is such a `$( )`. A plain note that mentioned `gh` in the same command was refused for it. The guard now reads that exact line as a plain word. Any other substitution is judged as before.

## What to Tell Your User

Nothing changes for you. I lose a little less time on refused notes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In seven days up to 24 December the guard refused 126 commands on one machine for a substitution. Its records hold no command text. In the one session that could be read, six refused commands were replayed as text: two pass with the change, four are refused as before. New cases in `tests/unit/dangerous-command-guard-fail-closed.test.ts` hold both sides.
