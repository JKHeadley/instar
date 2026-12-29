# Judging a new message opens a few earlier rows, not the whole conversation

## What Changed

When a person writes in a long conversation, the server opens a few earlier rows instead of all of them.

## What to Tell Your User

Your agent no longer opens every old message of a long conversation each time you write. That made it stand still for about a second.

## Summary of New Capabilities

None. An existing step does less work.

## Evidence

In the test a conversation of 3,000 short rows opens 12 instead of 3,000, and one of 3,000 long rows opens 100. One case takes 3,000 invented rows. With short ones 12 are opened and 12 are shown, with long ones 100 are opened and four are shown, and both times the rest is counted as left out. One puts 150 long messages of a person before the last message of the agent and still finds that message. One takes a short conversation with a row whose words are gone and gets the lines and the number that are right for it. Only the first fails without the change; the other two guard what must stay.
