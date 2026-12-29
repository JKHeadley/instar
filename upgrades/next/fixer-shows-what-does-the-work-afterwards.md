# The fixer shows what does the work after it stops something

## What Changed

The automatic fixer now has to show what does the work after it stops or removes something, and its reviewer refuses a repair that does not.

## What to Tell Your User

Repairs your agent makes by itself are checked for one more kind of mistake. This works only where automatic repairs are switched on.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before this change the new case fails, because neither text says a word about what does the work afterwards. The new case reads the finished instructions of both, as they are sent. The fixer is told to look what depends on the thing it stops. The reviewer has the matching reason to refuse. The text for design drafts is unchanged, letter by letter.
