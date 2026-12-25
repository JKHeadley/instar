# Work and messages are lost less easily, and the start waits less

**Change class:** correction — corrects: observed: a report of 23 December 2026 (67555f14) of two working background programs that were interrupted after about 200 seconds, where a gap that can cause this is shown by a test; a report of December 2026 (563d2fa5) of a daily job whose sixth retry, planned in two hours, was lost when an update restarted the server three minutes later; a report of 25 December 2026 (8c0c42c9) of two handoffs that were answered with received and given up five minutes later without a reader; a report of 23 December 2026 (530ce9a0) that the start of the server waited 297, 587 and 335 seconds for the file sync after releases that removed many files — surface: the watchdog for stuck commands and the scheduler of the jobs and the answer to a message between conversations of one agent and the file sync at the start of the server

These four small changes share no file and are tested together.

The watchdog looks for programs that hang. It adds up the computing time of a program and of everything it started. When one of the parts was done, the sum became smaller, and the program could look idle although another part was working. Now a part at work counts for all programs above it. A program that hangs beside a busy one is still found.

When a job fails, the server plans up to six new tries, the last one two hours later. The plan lay only in memory. An update restarts the server, and the plan was gone, so a daily job could stay undone until the next day. The plan is now written down with the job. After a restart it is found once and keeps its old time and its number, so there are still never more than six tries.

An agent can send a message to another conversation of its own. When nobody was there, the answer still said "received", and after about five minutes the server gave up. The sender did not know. The answer now says that nobody has the message yet and that one should look before sending it again. How long the server tries stays the same.

When the server starts, it saves changed files into its store. It called the program git once for each file. After a release that removed thousands of files this could take minutes, and the scheduled jobs had to wait. All files now go to git in one call. If that call fails, the server does it one by one as before, and it saves nothing unless every file was taken.

To undo all four, revert the change.

## A program at work through its children is not taken for stuck

Your agent often starts programs in the background, for example a long test run. Sometimes one of them hangs. So that it does not hang for hours, a watchdog looks every half minute and may stop it.

How does it see whether a program hangs? It looks at how much computing time the program and its helpers have used so far. If the number grows, there is work going on.

There was a gap. Think of a building site with two workers. The site manager counts the hours of everybody who is there. In the evening one worker goes home, and their hours leave with them. The total is now smaller than an hour ago. The manager concludes: nobody is working here, and closes the site. But the second worker is still laying bricks.

That is what could happen here. One helper finished, its time dropped out of the sum, and the program looked idle although the other helper was busy.

Now the watchdog also looks at each worker. If one of them is at work, the site counts as open, and so does everything above it.

It does not count the other way round. A helper that hangs beside a busy one is still found. After six hours the watchdog asks in any case.

We saw two such interruptions in a report. We cannot prove that this gap was the reason, but the test shows that it can be.

To undo the change, revert it.

## A planned retry survives a restart

Your agent has jobs that run by the clock. If one fails, the server tries it again: after one minute, then five, and so on, the sixth time after two hours.

The server kept this plan only in its head. When an update came, the server was started anew, and the plan was forgotten. There is a check for missed jobs after each start. But it asks only: when did the job last run? The failed try counted as a run, so the check was content.

It is like somebody who says "I will call again in two hours", then goes to sleep and forgets it, while the list on the wall says: has already called.

Now the plan is written down beside the job: the time, the number of the try and the reason. After a start the check reads it. If the time has not come yet, it waits for the rest of it. If the time has passed, the job is tried once.

Before the try begins, the note is crossed out. So the same try cannot run twice, even if the server is started again in that moment. If the regular time of the job comes first, the note is thrown away, because the job runs anyway.

You are not asked about it. A question would make sense if another machine had taken over, but not after a simple restart.

What does not change: how often and after what time a job is tried again.

To undo the change, revert it.

## The sender learns that nobody is there right now

The parts of an agent write to each other. One sends a task to another conversation, the server types it into the session that runs there.

Sometimes no session is running there. Then the server keeps the message and tries again for a few minutes. If nobody comes, it gives up.

That is all right. But what did the sender learn? The answer was one word: received. It sounds as if the task had arrived. In truth only the server had it. The sender went on and thought the matter was settled. Five minutes later the message was put aside, and the task was never done.

It is like a letter that the porter accepts for somebody who has moved out. The porter says: received. He does not say that nobody lives there.

Now the porter says it. The answer holds one more sentence: the message is saved but nobody has got it, because no session holds this conversation right now. The server tries for a few minutes and then gives up. Look whether it arrived before you send it again.

Why that last part? Because the message can still arrive in those minutes. If the sender repeated it at once, the task could be done twice.

Nothing else in the answer changes. One part of the server counts such a message as accepted. It still does, and a test makes sure that it is sent only once.

To undo the change, revert it.

## The start no longer waits minutes for the file sync

Your agent keeps its notes and settings in a store that remembers every version. The tool for that is called git. When the server starts, it first saves what has changed since the last time.

For this it goes through a list of files and says to git for each one: take this one too. With five files nobody notices.

But some updates remove thousands of old files. Then the server says it thousands of times. And each time git opens its big table of contents, changes one line and writes the whole table anew.

It is like going to the post office with five thousand letters and queuing again for every single one.

In that time the server had already started, but the scheduled jobs waited. One report names almost ten minutes.

Now the server hands over the whole list at once. Git opens its table once and writes it once. In a trial with five thousand files that took a third of a second instead of fifty.

Which files are on the list has not changed. If git does not accept the list, for example because it is an old version, the server goes back to the old way, file by file. That is slow but safe.

If a single file cannot be read, the others are still taken. But nothing is saved as finished until all are there.

To undo the change, revert it.
