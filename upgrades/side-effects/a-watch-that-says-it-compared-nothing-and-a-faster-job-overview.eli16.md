# A watch that admits it saw nothing, and a job page that no longer stops the server

**Change class:** correction — corrects: observed: on 2026-12-23 and 2026-12-24 the watch that compares the machine keys of an agent read only its own machine in 720 of 720 checks, and its status did not say so; on 2026-12-24 one request for the overview of all scheduled jobs held an agent's server for 1.4 to 2.2 seconds, because it read a history of 187,078 runs once for each of 154 jobs — surface: the status of this watch in the list of safety checks; GET /jobs/history and the schedule page of the dashboard

These two changes share no file and are tested together. The first lets a watch say when it could compare nothing. The second reads a long diary once instead of once for every job.

## The watch over machine keys says when it compared nothing

An Instar agent can live on several computers. Each computer has a key, a bit like a signature that nobody else can copy. The others remember what that signature looks like. If two computers remembered different signatures for the same machine, something would be wrong: a mistake, or somebody pretending to be that machine.

So there is a watch. Every two minutes it asks all computers what they remember and compares the answers.

On one of our agents it got no answer from any of the others, for a whole day, 720 times in a row. It then compared its own list with nothing. A comparison with nothing never finds a difference. That is like a night guard whose torch is broken and who writes "saw nothing" in the book. It is true, but it does not mean that all is well.

The watch now writes down that the torch was broken: "compared with 0 of 4 other machines".

If the agent has only one computer, there is nothing to compare, and the watch stays silent about it. It also stays silent before its first check.

This change does not repair the torch. Why the others do not answer is known: this part of the agent is still in practice mode. Taking it out of practice mode is a decision of its own.

To undo the change, revert it; nothing is stored differently.

## The overview of all jobs reads the run history once

An Instar agent runs small jobs on a schedule, some every few minutes. It keeps a diary: one line for each run, with the time and whether it went well. After some months the diary has a lot of lines. On one of our agents it has 187,078.

There is a page that shows all jobs with their figures: how often each ran, how often it failed, how long it takes. To fill in the first job, the agent read the whole diary from the first line to the last and picked out the lines of that job. For the second job it read the whole diary again. With 154 jobs it read the same diary 154 times.

While it does that, it can do nothing else. Messages and other pages wait, for one to two seconds, every time somebody opens the page.

Now it reads the diary once and puts each line on the pile of its job. Then it counts each pile. The result is the same, and it takes about a tenth of the time.

It is like sorting the post for a house with 154 flats. You would not go through the whole bag again for every flat. You go through it once and put each letter into the right box.

The diary itself does not change, and nothing is left out of the figures. To undo the change, revert it.
