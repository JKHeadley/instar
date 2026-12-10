<!-- bump: patch -->

## What Changed

When another machine asks for journal entries, the serve stops reading once it reaches what that machine already has, instead of reading every journal file whole.

## What to Tell Your User

Echo should stall less often when its machines sync. You do not need to do anything.
