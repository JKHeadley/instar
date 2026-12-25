# The command guard no longer refuses a note or a search beside a time stamp

<!-- bump: patch -->

## What Changed

The command guard refuses a command that names `gh` and also holds a `$( )`, because a merge could be hidden in it. A time stamp such as `$(date +%H:%M)` is such a `$( )`. A plain note or a search that only mentioned `gh` was refused for it. The guard now reads a clock with a plain format as a plain word. A format that could spell a command, and any other substitution, is judged as before.

## What to Tell Your User

Nothing changes for you. I lose a little less time on refused notes and searches.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December, within eight hours of the last repair, ten refusals of commands that only named `gh` were counted: five notes and five searches. In the seven days up to 24 December the rule refused 189 commands on one machine. New cases in `tests/unit/dangerous-command-guard-fail-closed.test.ts` hold both sides.
