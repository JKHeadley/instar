<!-- bump: patch -->
# Plain questions about pull requests are no longer refused

## What Changed

The command guard refused a command with a shell substitution when the letters "merge" stood anywhere in it, even if it only asked GitHub when a pull request was merged. It also refused a read whose number stood in a plain variable. Both pass now, as long as every GitHub call in the command is a plain read. Real merges are checked as before.

## What to Tell Your User

Nothing to do. I can look up the state of pull requests without being stopped by mistake. The protection against merging a change whose tests have not passed is the same.

## Summary of New Capabilities

None. This is a correction.

## Evidence

253 refusals of this rule from 22 to 25 December, read from the guard's own log. The twelve commands of 25 December whose sessions were asked were reads or notes.
