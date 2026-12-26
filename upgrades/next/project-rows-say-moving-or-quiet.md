# Every project row says whether it is moving or quiet, and which ones the owner started again

## What Changed

On the Work page every project now says "Moving" when something happened within the last day, and otherwise "Quiet since" with the day. This goes by the last message in its chat. Where that is not known, a project with progress checks goes by what they last saw, and any other row says that it is not known. A project its owner started again can carry the day: an entry of `chiefOfStaff.restartProjects` may end in `@YYYY-MM-DD`. The line about cards that could not be handed to the agent leaves out quiet cards, which are held back on purpose.

## What to Tell Your User

Look at the Work page to see which projects are running and which rest. A project you started again says so, with the day.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tests with invented projects: a row reads Moving up to one day and Quiet from then on, for projects with and without checks; an unknown, unreadable or failing last message is never called quiet; the day of a restart is shown until the project is paused or done, and a wrong date is ignored; an entry with a day still allows the restart it names; a quiet card is not counted as failed and a truly parked one still is. Through the running server a topic nobody checks reads Moving with the day of its restart.
