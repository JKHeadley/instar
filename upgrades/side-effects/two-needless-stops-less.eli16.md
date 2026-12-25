# Two needless stops less

**Change class:** correction — corrects: observed: on 25 December 2026 the next change waited more than a minute for the test computer at 00:12:34 (#5151) and 06:23:54 (#5186), and between 01:00 and 06:20 the server stood still 20 times for 1 to 2 seconds — surface: the wait between two test runs, and the server answers without a short stop every two minutes

These two small changes share no file and are tested together. Each takes away a stop that nobody needed.

Before our test computer begins with a change, it asks which version of the program is the newest. Sometimes another change goes in at that very second. Then the answer is already old, and the line rightly does not use it. But it waited a whole minute before it asked again, and the test computer had nothing to do. Now it asks again after five seconds. If no answer came at all, it still waits a minute, so that it does not ask again and again.

Every two minutes the server also looks at each running session to see whether it is stuck. It did that for all sessions in one go and could do nothing else in that time. With many sessions the whole server stood still for one or two seconds. Now it lets waiting work go first before each session. It still looks at the same sessions and reports at the same point.

To undo both, revert the change.

## The next test run no longer waits a minute when a landing got in between

Before our test computer begins with a change, it asks: which version of the program is the newest one right now? It then tests the change together with exactly that version.

Sometimes another change goes in at the very second in which it asks. Then the answer is already old when it arrives. The line notices this and does not use the answer. That is right. But then it waited a whole minute before it asked again, and often some seconds more, because nobody woke it when the minute was over. During this time the test computer had nothing to do.

The minute has a good reason in another case: when the other side does not answer at all, we should not ask again and again. But here the other side did answer, quickly and correctly. Only something new had happened in between.

So the line now makes a difference. If the answer was good and only overtaken, it asks again after five seconds and sets itself an alarm clock for that. If there was no answer, or it came much too late, it waits a minute as before.

This happened twice today in 33 test runs. With more changes waiting in line it could happen more often, because the line then asks right when the change before goes in.

## The check for stuck sessions no longer freezes the server

Imagine a big house with one lift. Every two minutes a guard goes round and looks into each of the 29 rooms: is everybody all right in there? That is useful. Now and then somebody really is stuck.

But the guard has a bad habit. For the round he takes the lift and keeps it until he has seen all 29 rooms. During that time nobody else can use it. The person who wants to go to the kitchen waits. The person with the parcel waits. It is only one or two seconds in our case, but it happens again and again, all day and all night.

Our server had this guard. Every two minutes it checked all running sessions for signs of life. For each session it asked the terminal program three or four short questions, and while it asks, the server can do nothing else. With 29 sessions that made about 105 questions in one go.

The repair is one line. Before each room the guard now steps out of the lift and lets the people who are waiting go first. Then he goes on. The round takes a little longer in total, but nobody waits longer than one room takes.

He still looks at the same rooms, asks the same questions and calls for help at the same time as before. Only the pause between the rooms is new.

What can go wrong? A session may end while the guard is still on his round. Then his questions about it get an empty answer, which the program already knows from before, and on the next round the session is no longer on the list. Nothing is ever stopped by this check; it only reports.

If something is wrong with the change, we take it back in one step. Nothing is stored.
