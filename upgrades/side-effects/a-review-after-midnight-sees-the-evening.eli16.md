# A review after midnight sees the evening, a job that cannot run is not counted as healthy, and the spare copy is kept

**Change class:** correction — corrects: observed: a review of recent work just after midnight saw only the new day and missed the work of the hours before, reported on 24 December 2026; a summary counted a supervisor as healthy because it had no recorded failures, although the job list showed that it was inactive; since 23 December 2026 every checked copy of the running version was refused with verify:manifest — surface: the list of recent activity an agent reads before it decides what to remember and the category report about the scheduled jobs and after an update the machine has a local copy from which a damaged install can be restored

These three small changes share no file and are tested together.

Your agent reviews recent work from time to time for useful lessons. A review just after midnight could miss the work of the hours before. It now looks across the change of date, within the same reading limits. If you wrote your own review instructions, the update leaves them alone.

A report about groups of jobs called a job healthy when it had no failures, even if nothing could run it. The report now checks whether the job can run at all. If it cannot tell, it leaves the job out of both counts and still shows the earlier results.

After an update the agent keeps a complete copy of the program it is running, so that a damaged program can be repaired without the internet. Before it keeps the copy, it compares it with the original. That comparison also looked at a number on links that has no effect, and so every copy was thrown away. Now only what counts is compared.

To undo all three, revert the change.

## A review after midnight sees the evening

Every few hours the agent looks back over its work for lessons worth remembering. It keeps a separate activity file for each day, with the date changing at midnight in universal time. On 24 December a review began shortly after that change. The newest file had only a small part of the work the agent was meant to consider.

The review now starts with the last four hours and works out which daily files cover them. It takes the newest lines first. If there is room left in the sample, it fills that space from the previous day and puts those earlier lines first for the reader. It checks the time on each event so that older work stays outside the review. On a day when the entire period falls in one file, it reads that file once.

The limit remains 500 lines in total, with the last 100 significant events shown in detail. A busy period can still fill the sample. The update also recognizes two older versions of the standard instructions. A change you made to the instructions, the schedule or whether the job runs is preserved.

To undo the change, revert it.

## A job that cannot run is not counted as healthy

A job can be switched on in the settings even when the program needed to run it is inactive. On 26 November the detailed job list showed that a supervisor was inactive. The summary for its group still counted it as healthy. The two answers made it difficult to tell whether the supervisor was actually available.

The summary had checked two things. Was the job enabled, and did it have any consecutive failures? A job that never gets a chance to start can have no recorded failures. That alone could give it a clean bill of health.

The summary now uses the same information as the detailed list. It checks whether a job has an active program or can run in a regular session. That distinction matters because some jobs can switch to a session and keep working, while the supervisor in the report could not.

Sometimes the service cannot tell which programs are available. In that case it keeps earlier failures visible in the history but leaves the job out of both the healthy and failing counts. Reading a report never changes how a job runs.

To undo the change, revert it.

## The spare copy of the running version is kept

Every machine keeps a spare key: a complete copy of the program it is running. If the program is ever damaged, the machine can use the spare and does not have to fetch a new one from the internet.

Before the spare is hung on the hook, somebody compares it with the original, piece by piece. That is right, because a spare that does not fit is worse than none.

But the comparison also looked at something that does not matter: the colour of the little tags on some of the pieces. The tags are links, which only say "the real piece is over there". When the original was put together, the tags came out red. The copying machine always makes them blue. So the comparison said "different" every time and threw the spare away, although every real piece was the same.

On a Mac the colour of such a tag, its permission number, does nothing at all. What counts is where the tag points and whether the real piece there is right. Both are still compared. Only the colour is not looked at any more.

What changes for you: nothing you can see. This reason to throw the spare away is gone; whether a spare then hangs on the hook we look up after the next update. In a trial the program ran again 14 seconds after it was damaged, without the internet.

If the change turns out wrong, we take it back in one step. The worst that can happen then is what happens today: no spare.
