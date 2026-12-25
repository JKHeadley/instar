# Two things that made the server stand still are gone

**Change class:** correction — corrects: observed: on 25 December 2026 between 09:05 and 10:05 a question for the inbox without a limit froze the server 4 times for more than two seconds and gave the asker nothing after 20 seconds; on 25 December 2026 between 09:05 and 10:05 the look of the watchdog for sessions stopped by a rate limit held the server for 23 seconds — surface: the answer to a question for the inbox or the outbox and the look of the watchdog for a rate limit

These two small changes share no file and are tested together.

When an agent or a scheduled job asked for its messages without saying how many, the server read its whole history and stood still for a moment, and the answer often came too late. It now gives the newest 200 at once and says whether there are more.

A guard on the server looks at every running session twice a minute. The server stood still during each look, which added up when many sessions ran. It now looks in the background, as the other guards already do. It looks as often as before and decides in the same way.

To undo both, revert the change.

## A question for the messages without a limit gets the newest page

Agents and scheduled jobs ask the server for their messages. Most say how many they want. Some do not, and then the server took out every message it had ever kept, sorted them all and only then answered.

Think of a post office. Somebody asks: what came for me? The clerk carries every letter of the last month to the counter before saying a word, and the queue behind waits. The person asking has long gone.

Now the clerk brings the newest 200 letters and says whether there are more. Who wants older ones asks for the next pile. The part for sent messages had a second fault: it gave any letters, not the newest. That is right now too. Inside the server, where all messages are really needed, nothing changes, and no message is moved or deleted.

To undo the change, revert it.

## The watchdog looks at the sessions in the background

A guard on the server looks at every session twice a minute. It wants to find a session that has stopped because the provider said: too many requests, try later. Such a session is started again by itself.

To look, the guard asked for a picture of the screen and waited at the counter until it had it. While it waited, nobody else was served. One look is short, but with thirty sessions, two looks a minute, it adds up to almost half a minute in an hour.

The other guards already do it differently: they order the picture and let others go first until it is ready. This guard now does the same. It looks as often as before, at the same lines, and decides in the same way. Ordering still takes a moment, so about half of the waiting goes away and not all of it.

To undo the change, revert it.
