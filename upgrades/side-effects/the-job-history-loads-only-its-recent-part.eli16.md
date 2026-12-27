# The server loads only the recent part of the job history

Your agent runs jobs on a schedule and writes down every run: when it began, how it ended, what it left for the next one. This list is never cut. That is on purpose: it is the memory of the agent.

But each time the agent started, it read the whole list from the first day on and kept all of it in its head. The longer an agent has been running, the longer that took, and during that time it could do nothing else. Hardly anybody ever asks for the old part.

Now it reads about the last two weeks. The rest stays in the file. If you ask about something older, for example a job that runs once a month, the agent looks it up there. The first such look takes a moment, and then it remembers the answer.

One thing is different to read. A total without a range used to count everything since the first day. Now it counts the last 14 days, and it says so. If you ask for a longer time, you get all of it.

To undo the change, revert it.
