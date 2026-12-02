# Job-launch test: no more racing the test agent's start-up jobs

## What this is

One end-to-end test starts a real throwaway Instar server, asks it to run a job, and checks that the job was launched with the right settings. The fake Claude program the test uses stays alive for two minutes every time anything launches it. A brand-new Instar server also starts a few of its own built-in jobs at boot, such as a health check. Those launched the fake program too, so for two minutes they held both of the server's job slots. When the test then asked for its job, the server said "queued" (correctly: both slots were busy), and the test, which expected "triggered", failed together with the two tests after it. This happened on a pull request tonight and on another one on 27 November, costing a whole verification run each time.

## What already exists

The server already handles a full house correctly. It queues the job and starts it the moment a slot frees up.

## What is new

1. The fake Claude program now exits straight away when it is launched for a built-in job rather than the job being tested, so built-in jobs free their slot in seconds.
2. The test accepts "queued" as a correct answer, as well as "triggered", and then waits up to 90 seconds for its job to actually start.

## Safeguards

- Everything the test checks about the launched job is unchanged: the run record, the launch settings, the single effort flag and the version patch.
- A server that queued the job and never started it would still fail the test.
- Only the test file changes; nothing in Instar's own code changes.

## What you need to decide

Nothing. The test line owner (Throughput) asked for this fix after reading the failure record, and it can be undone by reverting one commit.
