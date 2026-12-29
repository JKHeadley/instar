# A job with one date survives a restart, and a short stall no longer turns a test red

**Change class:** correction — corrects: observed: on 28 December 2026 three one-off jobs whose time came shortly before a restart never ran, and nobody was told — surface: scheduled jobs

These two small changes share no file and are tested together.

A job that was meant to run once disappeared when the server restarted while the job was due or waiting its turn. Now the agent finds such a job after the start and runs it once. The job is told how late it is, so that it does not repeat work that is already done.

A test turned red because the computer stood still for some seconds and a small test server closed its idle connection in the meantime. The test servers no longer do that. The program does not change.

To undo both, revert the change.

## A job with one date survives a restart

An agent can be given jobs that run every day, and jobs that run once: "on the 28th at 10:00, look at this". Some jobs have to wait a little for a free place before they start.

When the server restarts, the list of waiting jobs is empty again. For jobs that repeat this does little harm: after the start the agent looks which of them missed their time and runs them. To find that out it asks for the job's next time. A job that runs once has no next time after its date, so it was passed over. It was gone, and nobody was told.

That was seen three times on 28 December 2026, within a quarter of an hour, before one restart.

Now the agent also looks at jobs with a single date. If the date has passed and the job has not run since, it runs right after the start, and only once. Because it comes late, its text begins with a sentence that says how many minutes late it is and asks it to look first whether the work has already been done or is no longer right.

A job that has run, one whose date is still ahead, and one that is switched off are left alone.

## A short stall no longer turns a test red

Instar can hand its long test runs to other machines. Before it does so, it asks each machine how it is doing. A set of tests checks this with small stand-in machines: tiny web servers inside the test itself.

Such a server closes a connection that nobody has used for five seconds. Normally that never matters, because a whole case takes less than a second. But on 28 December 2026 the computer that ran the tests stood still for several seconds. In the meantime the server closed its idle connection, and the next question went out on a connection that was already gone. The program then took the stand-in machine for unavailable and did not give it the second run. The case waited for that run in vain and turned red, although nothing was wrong with the change being tested.

We stopped the test for eight seconds on purpose, at different places. At one of them exactly this picture appeared. With this change the stand-in servers no longer close idle connections by themselves, and the second run starts after the same stall.

The program itself does not change, and nobody who uses it notices anything. In real use it asks a machine again about half a minute later, so one lost question costs little there.

One thing is not proven: the record of that day does not name the lost question, so it is likely, not certain, that this was the same connection.
