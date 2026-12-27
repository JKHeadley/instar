# A session that broke off reads as failed, and a download that hangs is started again

**Change class:** correction — corrects: observed: the standards job on main ran into its 15-minute limit while its download hung; a session outside a scheduled job that ended with an error was stored as completed — surface: .github/workflows/ci.yml and scripts/standards-coverage.mjs and src/core/SessionManager.ts

These two small changes share no file and are tested together.

One of the four jobs on GitHub that download the whole history could still hang until its time was up. It now gives up after a minute and tries again, like the other three.

When a program ends with an error, its session is now always stored as failed. Until now that was true only for scheduled jobs; other sessions were stored as completed.

To undo both, revert the change.

## The last full download on GitHub has the same limit as the others

After a change has landed, GitHub runs a set of jobs over our program. Four of them first download the project with its whole history. Normally that takes about a minute.

On 26 December we taught three of these four jobs to give up when a download hangs, and to start it again. The fourth was left out. It checks that every rule in our constitution has something that really enforces it, and it also guards its own form: if anybody changes how this job is built, it refuses. That is useful, because nobody can quietly weaken it. But it also refused the new setting.

On 27 December exactly this fourth job hung. Its download stood for 15 minutes, which is all the time the job has. The run was shown as broken, although nothing in our program was wrong.

Now the job has the same setting as the other three. If less than 1 MB a second arrives for a whole minute, git gives up, and the download step starts again by itself, up to three times.

The guard was changed together with it. It is not looser than before: it expects exactly these two settings with exactly these two values. If one is missing, if another one is added, or if a value is different, it refuses. A test tries each of these three cases.

What we do not know: why the download hung. The log shows nothing for that time.

If all three tries are too slow, the job still fails, but after a few minutes.

Nothing changes in the agent itself.

## An ending with an error is never stored as completed

When a program ends, it leaves a number behind. Zero means that everything went well. Any other number means that it broke off with an error. Instar starts programs such as Codex and Claude Code, and when one of them ends, it writes down how that went.

For scheduled jobs this has been right since 22 December: a job that ends with an error is stored as failed. For every other session an exception was left. If a chat, or a piece of work that was not started by the schedule, ended with an error, Instar wrote the error into its log of endings, but stored the session itself as completed.

That is not only untidy. Somebody who looks at the list of sessions sees finished work where the work broke off. In our own logs this happened to 8 Codex sessions and 58 Claude Code sessions since the end of August.

Now one rule holds for all of them: a session that ended with an error is failed. A session that ended without one is completed.

What stays the same: the reason that is written next to it. Instar uses that reason to start a session again when it broke off while starting, and that works as before.

One small thing changes with it. Instar keeps failed records of chats for one hour and completed ones for a day. That rule is not new, but these sessions now fall under the first half of it. The log of endings keeps the exit code and the reason for longer.

What this does not repair: on some Linux systems the last line of a program can get lost, so that Instar knows that a session failed but not why. That is a separate change.
