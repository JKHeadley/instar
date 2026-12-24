# Shorter server stops, and the right number of jobs

**Change class:** correction — corrects: observed: on 2026-12-24 the page about the quality of decisions held a server for 2.3 to 3.0 seconds, the check of the scheduler expected 115 jobs where 208 were loaded and advised a restart, and the background reading of 20,308 episode files was given up after two minutes, so that a later search held everything for 4.4 and 5.2 seconds — surface: GET /decision-quality; scheduler health in the system review; GET /context/working-memory

These three changes share no file and are tested together. The page about the quality of decisions no longer writes a complete report to look at one number. The check of the scheduler counts all jobs. The reading of old notes after a restart is finished instead of given up.

## The page about the quality of decisions asks only for what it shows

An Instar agent asks a language model for help many times a day: is this message urgent, is this task finished, should this program be stopped. It writes down each of these questions. After some months one of our agents had written down more than a million.

There is a page that shows how good the decisions are. It also warns about two odd things: a place that asks the model but never writes down what was decided, and a place that should never ask the model but does. To find out, the page needs two simple answers for each place: did it ask at all, and did it ask at least twenty times?

Until now the page built the complete report about all one million questions, with averages, slowest cases and the names of all models, and then looked at one number in it. That took about two seconds, and in that time the agent could do nothing else. Messages waited.

Now the page asks only what it wants to know, and stops counting at twenty. It is like asking whether a library has at least twenty books about horses: you walk to the shelf and count to twenty. You do not write a catalogue of the whole library first.

Two other questions of the same page were also asked the long way round. They now start with the short list, 23,452 judged decisions, instead of the long one with 179,146 decisions.

The page shows the same as before. To undo the change, revert it.

## The check of the scheduler counts all jobs

Imagine a school that used to keep every class on one timetable. Now some departments also keep their own timetables. If a class appears in both places, the department has the latest time. The person opening the classrooms knows this. The person checking attendance still looks only at the original timetable.

That is what happened to the job scheduler. On one machine the scheduler loaded 208 jobs. The health check expected just 115 because it read only the older list. It told the operator to restart the server even though every one of the 93 additional jobs had its own schedule file. A restart would have loaded the same jobs again.

The check now uses the scheduler’s own rules to read the combined list when separate schedules are present. Adding up the two lists would give the wrong answer because a job can appear in both. The regression test puts one job in both places, one only in the old list and one only in a separate file. Three jobs should pass. If the scheduler then reports only two, the check should warn again.

This changes the health report. It leaves the schedules, job contents and the decision to run each job alone. Other warnings on the health page remain independent.

## The reading of old episodes after a restart is finished

An Instar agent keeps short notes about what it did, called episodes. After some months there are many of them. One of our agents has 20,308, each in its own file.

When a conversation starts, the agent looks for old episodes that fit. To search quickly it needs a list of all of them, and after a restart it has to make that list again by reading every file. If it did that at the moment of the first search, everything else would wait. So it makes the list quietly in the background, one file at a time.

There was a safety rule: after two minutes, stop. It was meant for a file that can never be read, so that the agent does not wait for it for ever. But the clock started at the beginning. With 20,308 files the work simply takes longer than two minutes, about four on that computer. So the agent stopped halfway, both times it was started that day. The next search then had to read the other half at once, and for about five seconds the agent could do nothing else.

Now the clock starts again after every file. As long as files are being read, the agent goes on. Only if nothing comes for two whole minutes does it stop.

There is a price. While the list is being made, a search finds only the episodes that are already on it. That used to last two minutes at most. Now it lasts until the list is complete.

Nothing is stored differently. To undo the change, revert it.
