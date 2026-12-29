# Metrics pages count fairly, find a late link and count days in a row

**Change class:** correction — corrects: observed: on 28 December 2026 the overview of the project metrics counted projects that have no numbers yet among those that are not on course, a link to the metrics page that was delivered late stood unpinned in its conversation, and the page said Goal reached after one good day for a goal that has to be held for many days — surface: the metrics pages of the console, the pinned metrics link and the check of milestones

These three small changes are tested together.

The page with the numbers of your projects is easier to read. Projects that have no numbers yet are no longer counted as if they had fallen behind. One bar shows all groups, and each number names the day it belongs to.

Sometimes Telegram takes the link to the numbers of a project only a little later. That link then stood in the conversation without being pinned. Now the agent finds its own message and pins it, and it sends no second one. Daily numbers are looked for at least every six hours. A paused project keeps its page with its last numbers.

Some goals count only when they are held for a while, for example 14 days in a row. The page used to say that the goal was reached after the first good day. Now it shows the row with small beads. When the row begins again, the page says after which day and why. A day nobody measured is called not measured, never a miss.

To undo all three, revert the change.

## The metrics page counts projects without numbers apart

Each project can show how close it is to its goal. An overview puts all projects side by side.

Until now the overview said, for example, "1 of 7 on course". But two of the seven had no numbers at all. Nobody could know how they were doing, yet they looked like projects that had fallen behind.

Now the page says "7 projects" and, in large words, "1 on course". A bar shows all groups with their colour and their words: on course, not there yet, off their goal, not known yet, without numbers.

Some numbers are counted once a day, up to midnight. The page said "measured today 12:00 AM". That sounded like today, but the number belongs to the day before. Now it says "Counted through" and that day.

On the page of one project, the value, the goal and the time now stand above the picture, and the description of the goal comes after it. So the picture is on the first screen of a phone.

A project that has no value yet says so once. If it has named the day of its first number, that day stands there.

To undo the change, revert it.

## A metrics link that was delivered late is found and pinned

Each project can have a link to its page with numbers, pinned at the top of its conversation.

Sometimes Telegram takes no message for a moment. Then the link waits and is sent a little later. But the agent had already noted "failed". The message stood in the conversation, and nobody pinned it.

Now the agent looks first whether its own message is there. It compares the exact text. If it finds the message, it notes that and pins it. It sends nothing a second time.

If the message is not there yet, nothing happens. The agent looks again when the project has its next number.

Two more things are better. A number that is counted once a day was sometimes looked for only in the afternoon. Now the agent looks at least every six hours, so the new day is there in the morning. And a paused project keeps its page: the pinned link opens it, with the last numbers. They are grey after a while, because nobody measures them.

A project can also write down the day a step is due, when no milestone holds that day.

To undo the change, revert it.

## A goal that must be held counts its days or weeks in a row

Some goals are reached when a number is good once. Others are reached only when it stays good, for example for 14 days in a row.

The page did not know the second kind. After the first good day it said "Goal reached". That was too early.

Now a project can say: this goal must be held for 14 days in a row. The page then says "Day 4 of 14 in a row". Small beads show it: four are filled, ten are still empty.

If a day misses the goal, the row begins again. The page says after which day and with which value. If nobody measured on a day, the row begins again too, but the page says "not measured". It never calls that day a miss.

Today never counts, because the day is not over. When a number was measured twice on a day, the worse one counts.

For weeks the project's own program says how each week went, because only the project knows on which day its week ends.

A milestone on the goal itself waits for the whole row. A milestone can also ask for fewer, for example for the second good week. If the due day has passed and the row is not complete, the page is no longer green.

To undo the change, revert it.
