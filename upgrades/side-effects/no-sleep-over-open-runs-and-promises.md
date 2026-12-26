# An agent with an open run or a promise that falls due does not sleep through it: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 the check that lets an idle agent sleep did not ask whether a longer run was still open or whether a promised update or reminder would fall due, so a sleeping agent would have been silent about both. — surface: the sleep check now asks for open runs, promised updates and reminders, and a retry that a restart used to lose is taken up again.

Tier 1. Runtime file: src/commands/server.ts, src/monitoring/PromiseBeacon.ts, src/monitoring/SleepController.ts. Test file: tests/unit/PromiseBeacon.test.ts, tests/unit/SleepController.test.ts, tests/integration/sleep-controller-routes.test.ts, tests/e2e/check-in-reminder-tick-exactly-once.test.ts.

- **Harm removed.** An agent with nothing to do can stop its server to save power. This function is built, off, and has never been used for real. Two of the reasons: between two sessions a longer run looked like idleness, and nobody asked whether the agent had promised a sign of life or a reminder. Both would have been slept through. Reading it also showed that a promised update put off because of quiet hours was never taken up again if the server restarted in between. Read in the program on 26 December 2026; no missed promise is claimed.
- **Smallest change.** The sleep check gets three more facts it can already read: the open runs, the time of the next armed update, and the time of the next reminder that would really be posted. An update put off because of quiet hours is taken up at the next start.
- **Left out on purpose.** Sleeping stays off, and where it is watched only, it goes on only noting. No new setting, no new notice, no new stored value. Updates that were silenced for other reasons stay silent after a restart, as before.
- **Over-block and under-block.** An agent that has promised very frequent updates will hardly ever sleep. A send that hangs keeps the agent awake until it ends. Both are on purpose: better awake than silent.
- **Failure.** If the promises or the job times cannot be read, the agent stays awake. If a single file of a longer run cannot be read, the existing reader leaves that file out, so it cannot keep the agent awake. No other part of the program sees or continues such a run either; this is as before.
- **Does the server wait?** Nobody waits for it. The sleep check reads what is already in memory or in a small local list, once per check.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer looks at its own runs, updates and reminders. A reminder that belongs to another computer keeps nobody awake here.
- **External surfaces.** The answer of GET /sleep names an open run as the reason for staying awake, and its time for the next job can now also be that of an update or a reminder. Where promised updates are switched on, the first start after the update also brings back older ones put off because of quiet hours, up to the usual limit and grouped by conversation.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** what a sleeping agent could still owe somebody, besides its scheduled jobs.
- **Found:** open longer runs, promised updates and reminders. Each has its own place in the program that already knows the answer.
- **Changed:** the sleep check asks these places. It keeps no second list of its own.

## Constitution check

One completed run, 113 standards, six possible points, answered here; the code stays, one sentence was added to the overview.

- **A run file that cannot be read:** the existing reader leaves such a file out for every part of the program, also for the parts that would continue the run. An agent kept awake for it would be awake for a run that nobody carries on. A run that is seen but has an unreadable start does keep the agent awake.
- **Judgment within floors, open runs:** right as a limit. A run that waits overnight for something outside keeps the agent awake although it could have slept. The run does not record what it waits for, so the safe answer is awake. The cost is power, not a missed promise.
- **Judgment within floors, newest first:** the usual limit at the start and its order existed before and are unchanged. This change only lets updates put off for quiet hours take part in it.
- **Nothing that mattered is lost, the daily limit:** an update stopped by the daily spending limit stays silent after an ordinary restart, as before, and the record names it. This change makes sure that sleeping does not cause such a restart: while the retry is armed the agent stays awake.
- **Structure beats willpower, the daily counter:** the counter starting again after a restart is older than this change. It is the reason for the point above and is not made worse, because the agent does not sleep while a retry of this kind is armed.
- **An agent serves a team:** the sleep page is behind the same access check as before and names no run, no person and no content, only a number and a time.

## Framework generality

Sleeping is only allowed if the agent wakes in time for what it has promised. What cannot be read counts as a reason to stay awake.
