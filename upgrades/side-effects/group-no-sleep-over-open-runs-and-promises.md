- **Harm:** An agent with nothing to do can stop its server to save power. This function is built, off, and has never been used for real. Two of the reasons: between two sessions a longer run looked like idleness, and nobody asked whether the agent had promised a sign of life or a reminder. Both would have been slept through. Reading it also showed that a promised update put off because of quiet hours was never taken up again if the server restarted in between. Read in the program on 26 December 2026; no missed promise is claimed.
- **Smallest change:** The sleep check gets three more facts it can already read: the open runs, the time of the next armed update, and the time of the next reminder that would really be posted. An update put off because of quiet hours is taken up at the next start.
- **Left out on purpose:** Sleeping stays off, and where it is watched only, it goes on only noting. No new setting, no new notice, no new stored value. Updates that were silenced for other reasons stay silent after a restart, as before.

# Side-Effects Review — Group: an agent with an open run or a promise that falls due does not sleep through it

**Version / slug:** `group-no-sleep-over-open-runs-and-promises`

**Change class:** correction — corrects: observed: on 26 December 2026 the check that lets an idle agent sleep did not ask whether a longer run was still open or whether a promised update or reminder would fall due, so a sleeping agent would have been silent about both. — surface: the sleep check now asks for open runs, promised updates and reminders, and a retry that a restart used to lose is taken up again.

## Summary of the change

sleepWork counts autonomous runs not proven finished and takes the earliest of local job, armed beacon and due reminder (isCheckInReminderDue, local machine). PromiseBeacon keeps the fire time beside each timer; nextFireAt returns the earliest, or now while a callback is pending or a daily-cap retry is armed. start() re-admits quiet-hours rows through the ordinary boot cap and clears the mark only if the reason is unchanged.

## Composition

The single member is upgrades/side-effects/no-sleep-over-open-runs-and-promises.md, with its plain record upgrades/side-effects/no-sleep-over-open-runs-and-promises.eli16.md and its release fragment upgrades/next/no-sleep-over-open-runs-and-promises.md.

## Decision-point inventory

The time of an update is taken from the armed timer and not from the stored date for the next update, because no part of the program acts on that date. Paying for a restart: the daily spending counter starts again at zero and the retry is lost, so an armed retry of this kind keeps the agent awake.

## 1. Over-block

An agent with very frequent updates, a hanging send or a run with an unreadable start stays awake although it could have slept.

## 2. Under-block

An update silenced because the daily spending limit was reached stays silent after an ordinary restart, as before. A run whose file cannot be read is not seen.

## 3. Level-of-abstraction fit

Simplest sound route: The runs, the update timers and the reminder rule each keep their own answer; the sleep check only combines them.

## Framework generality

Sleeping is only allowed if the agent wakes in time for what it has promised. What cannot be read counts as a reason to stay awake.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A session of one of these runs already kept the agent awake; the new check covers the pause between two sessions. Cancelling an update removes its time as well.

## 6. External surfaces

The answer of GET /sleep names an open run as the reason for staying awake, and its time for the next job can now also be that of an update or a reminder. Where promised updates are switched on, the first start after the update also brings back older ones put off because of quiet hours, up to the usual limit and grouped by conversation.

## 7. Multi-machine posture

Each computer looks at its own runs, updates and reminders. A reminder that belongs to another computer keeps nobody awake here.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The sleep check now knows what the agent still owes, in the tests. That it does so in real use is shown only when a test agent has slept and woken once; until then the function stays off. Read in the program on 26 December 2026: the sleep check received no information about open runs, promised updates or reminders. No agent has slept in real use, so there is no count of missed ones.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop and no new timer. The update timers that exist already carry their time with them.

## Evidence pointers

tests/unit/PromiseBeacon.test.ts, tests/unit/SleepController.test.ts, tests/integration/sleep-controller-routes.test.ts, tests/e2e/check-in-reminder-tick-exactly-once.test.ts. Read in the program on 26 December 2026: the sleep check received no information about open runs, promised updates or reminders. No agent has slept in real use, so there is no count of missed ones.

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

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. No Security Stalls read the code and Simplify Instar the meaning, both independently, both PASS on the final version.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. Only a known end time ends a run. A missing or unreadable start keeps the agent awake.
2. The time of an update comes from the armed timer. Cancelling, replacing, firing and stopping remove it. The stored date for the next update is not used, because nothing acts on it.
3. A timer leaves its list before its send is finished. A counter covers that gap, also when the send fails.
4. A reminder counts only if the part that posts it is switched on, has a way to send, and would really post it at that moment on this computer.
5. After a restart only updates put off for quiet hours are taken up, the newest first and under the usual limit. The mark is cleared only if it still has that reason, and quiet hours are asked again before sending.
6. Limits: a run whose file cannot be read is left out by the existing reader; an update stopped by the daily spending limit stays silent after an ordinary restart, as before.
