# The job switch works, and jobs survive a failed migration

**Change class:** correction — corrects: observed: two agents reported on 2026-12-10 and 2026-12-15 that switching a built-in job answers with success words or an error and leaves the job as it was; and on 2026-11-21 the automatic job migration of an update failed its check and its rollback deleted the whole schedule folder, so 17 custom jobs of one agent stopped for hours — surface: the On and Off switch on the Schedule page, and the rollback of the job migration after a failed check

These two changes share no file and are tested together. An agent runs jobs by the clock. A job can be written down in one common list or in a small file of its own, and if both exist, its own file counts. The On and Off switch on the dashboard only wrote to the common list, so for many jobs it did nothing. Now it writes to the job's own file when there is one. A second way to switch a job on, used by programs, now says plainly when there is no such file.

The other change concerns updates of older agents. The update moves the jobs from the common list into the small files and then checks its own work. When something was wrong, it threw away the whole folder, with jobs that had been there long before. Now it remembers first what is in the folder and puts back exactly that.

There is nothing to set. Jobs keep the state they have until somebody uses the switch.

## The job switch reaches the job's own file

An agent runs jobs on a schedule. The dashboard has a switch for each job.

A job can be written down in two places: in one common list, or in a small file of its own. If both exist, the job's own file counts. The switch, however, only ever wrote to the common list. For a job with its own file it therefore changed nothing, and the dashboard showed an error that said the change was saved but had no effect. On our main computer 93 jobs have only a file of their own.

Now the switch writes to the job's own file when there is one. Otherwise it writes to the common list, as before.

A second way to switch a job on, used by programs, answered "ok" even when the job had no file of its own and nothing happened. It now says plainly that there is no such file.

There is nothing to decide or to set. Jobs keep the state they have now until somebody uses the switch.

## A failed job migration keeps the jobs that were there

An Instar agent can have jobs that run by the clock, like "send me the weather at seven". Older agents keep all of them in one list. Newer ones keep one small file per job, in a folder called schedule. When an old agent is updated, the update copies the list into the folder by itself. Then it checks its own work: is every job still there, is every time still the same, is every text you changed untouched?

If something is wrong, the update takes its work back. That is a good idea, but it took back too much. It threw away the whole folder, with every job that had been in it long before the update. On 21 November this stopped all 17 jobs of one agent for hours. The note it left behind even said that a person had wanted this.

Now the update first remembers what is in the folder. If the check fails, it puts back exactly that: changed files get their old text, files it added go away, and everything else is not touched. It is like a mover who takes a photo of the room first, instead of emptying the room when a chair does not fit.

The note now says that it was an automatic step after a failed check.

If a person asks for the rollback, everything works as before. To undo this change, revert it.
