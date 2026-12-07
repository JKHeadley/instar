## What Changed

The built-in reflection job builds its activity feed with python3 instead of jq, in both shipped copies (`getDefaultJobs()` and the markdown template). The feed was empty in two silent cases: on machines without jq, and, for the `getDefaultJobs()` copy, on every machine, because a JavaScript template literal removed the backslashes and the jq program did not compile. When no event can be read the job now prints a warning instead of looking like a quiet period.

## What to Tell Your User

My scheduled reflections could be reading an empty list of recent activity and concluding that nothing happened. They now read the real list, and they say so when they cannot.

## Summary of New Capabilities

None. This repairs an existing job.

## Evidence

Baseline run of both copies before the change: without jq, both printed no activity; with jq, the `getDefaultJobs()` copy failed with a jq syntax error. After the change both print the activity with and without jq. `tests/unit/reflection-trigger-activity-digest.test.ts` runs both shipped copies.
