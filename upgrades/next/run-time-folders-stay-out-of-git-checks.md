# Run-time folders no longer slow down git

## What Changed

Git no longer goes through the messages, backups, episodes and local counters of an agent at each check.

## What to Tell Your User

Nothing to do. The update adds four lines to the .gitignore of your agent’s home, if there is one.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In one home the load of git fell by more than nine tenths with these and some further folders on the ignore list. How much the four bring in another home depends on how many files lie there. Three new cases fail without the change: git sync keeps the fourth folder local, a new agent lists all four, and two updates in a row add each line once, keep the person’s own lines and leave the list inside the state folder alone. For the other three folders the first case shows that git sync kept them local before.
