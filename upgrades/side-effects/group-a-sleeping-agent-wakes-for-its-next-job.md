- **Harm:** An agent with nothing to do can stop its server to save power. This function is built, off, and has never been used for real. One of the reasons: it only woke for a new message. The place in the program that should name the next scheduled job always said that there is none. An agent that slept would have missed every job it had promised, a morning report for example. Read in the program on 26 December 2026, as part of finding out which built functions never do their work.
- **Smallest change:** The sleep check asks the running scheduler for the next job of this computer. The time is written beside the wish to sleep, and the part that stops and starts the server wakes the agent a little before it.
- **Left out on purpose:** Sleeping stays off, and where it is watched only, it goes on only noting. No new setting, no new notice, no new part. An agent does not yet look at open longer runs or at promises that fall due; before an agent with real work may sleep, that is added in a change of its own that is already ordered.

# Side-Effects Review — Group: a sleeping agent wakes up before its next scheduled job

**Version / slug:** `group-a-sleeping-agent-wakes-for-its-next-job`

**Change class:** correction — corrects: observed: on 26 December 2026 the server handed the sleep check no time for the next scheduled job at all, so a sleeping agent would only have woken for a message and would have slept through its own jobs. — surface: the sleep check gets the time of the next job of this computer, and a sleeping agent is started shortly before it.

## Summary of the change

nextLocalJobAt reads the enabled jobs of this machine and their next run from the scheduler: null for none, undefined for unreadable. evaluateSleep puts wakeAt and wakeLeadMs into its verdict, sleepRequestWriter into the wish, ServerSupervisor into the mark. wakeDeadline turns them into the moment to wake; checkWakeRequest wakes for the message flag or for that moment, on one path. start() reads the mark before it would start a missing server.

## Composition

The single member is upgrades/side-effects/a-sleeping-agent-wakes-for-its-next-job.md, with its plain record upgrades/side-effects/a-sleeping-agent-wakes-for-its-next-job.eli16.md and its release fragment upgrades/next/a-sleeping-agent-wakes-for-its-next-job.md.

## Decision-point inventory

An earlier form of this change put a line at the very beginning of the server start. The joined run on 26 December 2026 stopped it: one existing case demands that the configuration is loaded first. The line was not needed and is gone; the case is unchanged and stands in the list now. The note is a picture of the schedule at the moment of falling asleep. A job that is added while the agent sleeps would need a running server anyway. A mark beside a running server is old and is removed.

## 1. Over-block

A job with an unreadable time keeps an agent awake that could have slept.

## 2. Under-block

An open longer run between two sessions and a promise that falls due are not asked yet. That holds nobody up today because sleeping is off; the change for it is ordered and has to be in before an agent with real work sleeps.

## 3. Level-of-abstraction fit

Simplest sound route: The scheduler knows the next run, the sleep check decides, and the part that starts the server does the waking. Each stays with its own job.

## Framework generality

Sleeping is only allowed if the agent wakes in time for what it has promised. What cannot be read counts as a reason to stay awake.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A restart by hand and a reset still end the sleep. A message and a due job in the same moment start the server once. The check that watches for a dead server leaves a sleeping one alone, as before.

## 6. External surfaces

The sleep wish and the sleep mark, two small files the agent writes for itself, get two more values: the time of the job and how long before it the agent wakes. The answer of GET /sleep shows the time as well.

## 7. Multi-machine posture

Each computer looks at its own jobs. A job that belongs to another computer keeps nobody awake here. The part that starts the server and the server itself come with the same update; a sleep mark written by an older version has no time in it and wakes only for a message, as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A sleeping agent is now told about its next scheduled job and is started before it, in the tests. That it does so in real use is shown only when a test agent has slept and woken once; until then the function stays off. Read in the program on 26 December 2026: the time of the next job was a fixed empty value. No agent has slept in real use, so there is no count of missed jobs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop and no new timer: the check every ten seconds that already looks for a message also looks at the time.

## Evidence pointers

tests/unit/SleepController.test.ts, tests/unit/ServerSupervisor-sleep-wake.test.ts, tests/integration/sleep-controller-routes.test.ts. Read in the program on 26 December 2026: the time of the next job was a fixed empty value. No agent has slept in real use, so there is no count of missed jobs.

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

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The time comes from the running scheduler and not from a file. Jobs that are off or belong to another computer are skipped; one missing time makes the whole answer unreadable, and unreadable means awake.
2. The wish to sleep is read once and removed. If the mark with the wake time cannot be written, the error ends the attempt before the server is stopped.
3. The mark is read before the branch that would start a missing server. Without that a restart of the watching part would have ended every sleep.
4. A message and a due job use the same branch. It clears the mark first, so the server is started once.
5. A damaged mark gives the time zero: wake now. A mark of an older version has no time and waits for a message.
6. Limit: open longer runs between two sessions and promises that fall due are not asked. The function is off; the change for both is ordered and stands as a condition before an agent with real work sleeps.
