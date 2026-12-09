# Job script runners go to every agent

## What this is

Some built-in scheduled jobs were rewritten as small scripts. A script does the same check the job's AI session used to do, for example calling one local endpoint and reporting the result, but it starts no AI session and uses no subscription allowance. Until now these scripts ran only on development agents such as Echo. Every other agent still opened a session for each run.

This change turns the script runners on for every agent.

## What actually changes on a normal agent

Very little, on purpose. Which jobs run as scripts is still decided by two other controls that this change does not touch:

- the shipped exclusion list (`jobs.scriptRunners.disabledSlugs`), which still holds every converted job except `llm-decision-grading`, and
- code-owned audit gates, which keep any job whose script could call an AI model closed until that call is audited.

So on an agent with the default settings, one job moves: the hourly decision-grading job. It used to open a Haiku session 24 times a day. Now it runs a script that makes no model call. The health check and the other converted jobs keep their sessions.

## Why it is safe now

On Echo the scripts have run for 17 days (the bar is 14). The daily must-fail canaries, which feed each script a broken server answer and check that it reports a failure, ran 77 times in the last week with no failures. Two days, 7 and 8 December, have no canary rows. That was an outside fault: the job-run history grew past a reading limit, so the scheduler stopped running any script and fell back to sessions, and the canary rightly had nothing to test. The repair (#4426) landed on 8 December and the canaries resumed on 9 December.

## How to undo it

Set `jobs.scriptRunners.enabled` to false in the agent's config, or add a job to the exclusion list. The scheduler reads this live, so the next run goes back to a session. No data needs repair.

## What to decide

Nothing for the owner. This is the fleet step the job-cost-reduction spec planned (F6). The next step, moving the health check to scripts on every agent, needs its own change that edits the exclusion list.
