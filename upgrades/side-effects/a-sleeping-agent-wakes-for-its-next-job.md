# A sleeping agent wakes up before its next scheduled job: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 the server handed the sleep check no time for the next scheduled job at all, so a sleeping agent would only have woken for a message and would have slept through its own jobs. — surface: the sleep check gets the time of the next job of this computer, and a sleeping agent is started shortly before it.

Tier 1. Runtime file: src/commands/server.ts, src/lifeline/ServerSupervisor.ts, src/monitoring/SleepController.ts. Test file: tests/unit/SleepController.test.ts, tests/unit/ServerSupervisor-sleep-wake.test.ts, tests/integration/sleep-controller-routes.test.ts.

- **Harm removed.** An agent with nothing to do can stop its server to save power. This function is built, off, and has never been used for real. One of the reasons: it only woke for a new message. The place in the program that should name the next scheduled job always said that there is none. An agent that slept would have missed every job it had promised, a morning report for example. Read in the program on 26 December 2026, as part of finding out which built functions never do their work.
- **Smallest change.** The sleep check asks the running scheduler for the next job of this computer. The time is written beside the wish to sleep, and the part that stops and starts the server wakes the agent a little before it.
- **Left out on purpose.** Sleeping stays off, and where it is watched only, it goes on only noting. No new setting, no new notice, no new part. An agent does not yet look at open longer runs or at promises that fall due; before an agent with real work may sleep, that is added in a change of its own that is already ordered.
- **Over-block and under-block.** An agent with one enabled job whose time cannot be read never sleeps until that is repaired. That is on purpose.
- **Failure.** If the time of the job cannot be read, the agent stays awake. If the note cannot be written, the server is not stopped. If the note is damaged, the server is started at once.
- **Does the server wait?** Nobody waits for it. Starting takes as long as any start, so a job can begin a little late if the start takes longer than the time planned for it.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer looks at its own jobs. A job that belongs to another computer keeps nobody awake here. The part that starts the server and the server itself come with the same update; a sleep mark written by an older version has no time in it and wakes only for a message, as before.
- **External surfaces.** The sleep wish and the sleep mark, two small files the agent writes for itself, get two more values: the time of the job and how long before it the agent wakes. The answer of GET /sleep shows the time as well.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** why the finished sleep function is not in use, and what wakes a sleeping agent.
- **Found:** only a new message and a restart by hand wake it. The place for the next job was left empty on purpose until the waking existed.
- **Changed:** the waking exists now, on the way that is already there for a message.

## Constitution check

One completed run, 113 standards, four possible points, answered here; the code stays, one sentence of the conclusion is changed.

- **The agent is always reachable:** sleeping itself is not new and stays off. A message still starts the server, as before. This change makes a sleeping agent better reachable, because it now also comes back for its jobs.
- **Judgment within floors:** the check runs every ten seconds, and the agent is started two minutes before the job unless another lead is set. Ten seconds are small beside that. If a start takes longer than the lead, the job begins late and is not lost. How long a start really takes is measured on the test agent before anybody else sleeps.
- **Migration parity:** a sleep mark of an older version holds no time, so none can be read from it. No agent has slept in real use, so there is no such mark to bring over. If one existed, a message or a restart by hand ends it, as before.
- **Evidence for a repair:** right. The conclusion said that no job is missed any more; it now says what the tests show and that the real proof is still to come, on a test agent by 5 January.

## Framework generality

Sleeping is only allowed if the agent wakes in time for what it has promised. What cannot be read counts as a reason to stay awake.
