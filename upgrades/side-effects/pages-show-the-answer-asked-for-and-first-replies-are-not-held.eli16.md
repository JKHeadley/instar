# Three pages show only the answer you asked for, and first replies are not held

**Change class:** correction — corrects: observed: on the Development page a late answer for another number of days stood under the chosen one, for example 14 merges under 7 days; a memory lookup made as "me" stayed on the page under "people in this topic", and an older lookup that ended late replaced the newer result; after "Show older corrections" had failed once, a good retry still showed the failure and none of the corrections it had loaded; a full test run failed on 25 December 2026 when the computer's clock was set back by 64 ms during the start wait of the Telegram sender — surface: the section "Pace" on the Development page and "Look up a memory’s sources" and "Look up an entry by its id" on the page "How I’m doing inside" and "Earlier corrections" on the page "What I’ve learned about you" and Telegram sending after a server start

These four small changes share no file and are tested together.

On the Development page, the section "Pace" could show the merges of 14 days under the button "7 days", when the page refreshed itself just as you chose. Now numbers always belong to the days you chose. While they are being read, the page says so and shows no older numbers in the meantime.

In "Look up a memory’s sources" you can choose "See it as" to check what other people may see. A result you had looked up as yourself stayed on the page when you chose other people, as if they could see it. Now it disappears when you change the id, the kind or the audience, and you press "Look up" for the new choice.

On the page "What I’ve learned about you", "Show older corrections" could get stuck. If it failed once, a second press loaded the corrections but did not show them, and the note about the failure stayed. Now they appear as soon as a retry works, and the corrections that were already on the page stay there.

After a start, the server waits a moment before its first Telegram message. The wait ran on a timer, but the check behind it read the ordinary clock. When the computer set its clock back in between, the first message was held. Both now use a clock that only moves forward, and the wait is as long as before.

To undo all four, revert the change.

## Pace figures stand under the days they were read for

The Development page shows how many changes were merged in the last 7, 14 or 30 days. You choose the days with a button. The page also reads everything again every 30 seconds.

Those two could get in each other's way. If a refresh for 14 days was already on its way when you pressed 7 days, its answer came in after yours and replaced the numbers. The button still said 7 days, but the page showed the 14 days' total. It is like asking for the small bill and being handed the big one with the small one's name on it.

Now every answer carries the number of days it was asked for. The page shows it only under that number, and an older answer never replaces a newer one. Until your numbers arrive, the page marks your choice at once and says "Reading the last 7 days…".

To undo the change, revert it.

## A memory lookup shows only what it was asked for

The dashboard can show why the agent believes something: you type the id of a memory and see its sources. A second choice, "See it as", lets you check what other people would see.

That check could mislead. If you looked something up as yourself and then chose "people in this topic", the page kept your own result on screen. It looked as if the people in the topic could see it, although nothing had been checked. It is like trying on glasses for someone else and forgetting to change the lenses. In the same way, a slow answer to an earlier lookup could replace the newer one.

Now a result belongs to the lookup that asked for it. As soon as you change the id, the kind or the audience, the old result goes, and you press "Look up" for the new one. Late answers to older lookups are ignored. The smaller box on the same page, "Look up an entry by its id", had the same fault with late answers and follows the same rule now.

To undo the change, revert it.

## Older corrections show after a good retry

The dashboard lists the corrections you have given the agent, a page at a time. "Show older corrections" loads the next page.

If that failed once, for example in a moment when the server was busy, the page never got over it. You could press the button again and the server could answer perfectly well, but the page still said that it could not load the corrections, and it hid what it had just received. It is like a mail clerk who leaves the note "nothing came" on the pile and never looks at the letters that arrive after it. When it was the last page, the button disappeared too, so there was nothing left to press.

Now pressing the button takes the old note away first. If the answer is good, the corrections appear. If it fails again, the page says so again, and the corrections that were already there stay.

To undo the change, revert it.

## A clock set back does not hold the first replies after a start

When the server starts, it waits one and a quarter seconds before it sends its first Telegram message. The wait makes sure that a server which has just stopped is not still sending at the same time.

The program measured this wait in two ways. It slept by a timer, which simply counts time. Afterwards a second place checked the clock on the wall to see whether the wait was really over. Normally both agree.

Computers correct their clock now and then. On 25 December 2026 a test machine set its clock back by 64 thousandths of a second just while a test was in that wait. The timer said the wait was over, the wall clock said it was not, and the message was held instead of sent. The test failed, and a run of about ten minutes was lost. A real server can meet the same moment: its first message would then be held for as long as the clock was set back.

Now both places use the same clock, one that only moves forward and that nobody corrects. The wait is exactly as long as before. A new test sets the wall clock back by a whole hour during the wait and checks that the first message may still go out on time.
