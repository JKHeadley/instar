# Main is tested once in full at the code host, and the job list calls only late jobs late

**Change class:** correction — corrects: observed: counted on 27 December 2026 from 30 runs, the check of main at the code host ran most files two or three times, took over an hour, and gave a result for about one landing an hour; on 26 December 2026 a job whose check had found nothing to do that same day was shown as 22 days past its next run; on 26 December 2026 the code still kept, for a job that is switched on again, the next time from before it was switched off, so the pages call it late although it missed nothing — surface: the main branch workflow and the job list in the console and in the phone app and the saved next time of a job

These three small changes are tested together.

After a change has landed, the code host runs all our tests once more as a safety net. It did the same work up to three times and left some files out. Now every file runs there once, so the result comes sooner.

Some jobs first check whether there is any work. When there was none, the job list still called the job late. It now shows the next regular time.

A job that you switch on again after some days is no longer called late either. A job that was really missed still is.

To undo all three, revert the change.

## The run of main at the code host tests every file once

After a change has landed, the code host runs all our tests once more, as a safety net under our own test machine. That net had two faults.

First, it did the same work several times. The jobs called "unit tests" were given a list that also held the two other kinds of tests. So those ran in the unit jobs, and again in their own jobs, and all of it on two versions of Node, the program that runs our code. One round took more than an hour. Changes land every few minutes, so most of them never got a result of their own.

Second, the net had a hole. The same list leaves out 126 test files that were once unreliable. Nothing else ran them there.

Now each kind of test has its own jobs with its own full list, split into three parts. Every file runs once and none is left out. Fewer places are used, and the result comes sooner.

The newer version of Node is tested once a day in a run of its own. We counted thirty days: that version alone turned main red three times, and each time it was the same fault in one test.

What could go wrong? A test that was never run there may turn out to be unreliable on Linux. Then main shows red although nothing is broken, and that test is repaired. Our own test machine decides about landings as before; it does not wait for this run.

## A job whose check found nothing to do is not shown as late

Some jobs look through the keyhole first. Is there work? If not, they go back to bed and look again later.

The list on the wall kept the time of the last real work. So a job that had looked this very day, and had found nothing, was written down as "weeks late". That was unfair to the job. And if another job really was late, nobody could tell the two apart.

Now, when the look through the keyhole says "nothing to do", the list gets the next time the job will look.

If the look went wrong, the list stays as it was. A job that could not see anything has not earned a tick. A job that nobody woke stays late as well.

How often the jobs look has not changed. No job starts more often or less often because of this. Only the word next to its name is now worth believing: late means that nobody looked, or that the look went wrong.

To undo the change, revert it.

## A job that is switched on again is not shown as late

Your agent has a list of small jobs, like watering the plants every morning. Next to each job stands when it is due again.

If you go on holiday and switch the watering off, nobody waters, and that is what you wanted. When you come home and switch it on again, the list still said: due last Monday. So it shouted "late!", although nobody had forgotten anything.

Now the list writes down the next real morning when you switch the job on again.

If a job was on the whole time and nobody did it, the list still says late. That is what the word is for. Turning the computer off and on again does not hide it either.

And the list only writes a date. Nobody runs out to water the plants just because you switched the job on; it waits for the next morning like every other day.

To undo the change, revert it.
