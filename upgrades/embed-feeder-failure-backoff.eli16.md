# Meaning-search indexing backs off while it keeps failing — plain-English overview

## What this is

Each Instar server quietly builds an index of conversation messages so people can search them by meaning, not just by exact words. A small background job does this. Every 10 seconds it takes a few new messages, turns each one into a list of numbers with a local model, and stores them.

## What was wrong

The job always waited exactly 10 seconds before its next try, even when the last try had failed. On 23 November the M5's model could not be downloaded. For about an hour and a half the job failed every 10 seconds and logged the same problem 577 times. Nothing was gained by trying that often, and the logs filled with copies of one error.

## What changed

Now, after a failed try, the job waits longer each time: 20 seconds, then 40, then 80, and so on, up to 10 minutes. Once a try really works, it goes straight back to 10 seconds. A try that was skipped on purpose, because the machine was busy, the model was missing or the feature was off, leaves the wait alone. A skip is not proof that anything was fixed. The job reports the problem once when it starts, once when the wait reaches 10 minutes, and once when it recovers.

While here, a small old timing bug was fixed too. If the job was stopped and started again while it was in the middle of a pass, it could end up running twice as often, and stopping it no longer worked fully.

## What stays the same

When nothing fails, the job behaves exactly as before. No settings change, and keyword search is not touched.
