<!-- bump: patch -->
# A command that only names gh is refused less often

## What Changed

The command guard refuses a command in which the program `gh` stands beside a shell substitution, unless every call is a plain read. It took the two letters for the program wherever they stood alone. Two places no longer count: a variable with this name that the same command sets to a plain word before using it, and a quoted search word of `grep`. Real merges are checked as before.

## What to Tell Your User

Nothing to do. I am stopped by mistake less often when I compare or search files. The protection against merging a change whose tests have not passed is the same.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Four refusals in the first hour after the last correction of this rule, on 26 December. All four sessions were asked, and none had called GitHub. The two that this change repairs are test cases now, in the form in which they were refused.
