- **Harm:** A scheduled job can fail again and again without any agent being told. That happens when neither the job nor the settings name a session for the repair. It was reported on 27 December 2026. The job stays broken until a person happens to look.
- **Smallest change:** When nobody is named, or nobody named is running, the scheduler picks one session of the agent that runs on this computer and sends it the message it already sends once per outage. The guide for agents says the same.
- **Left out on purpose:** No new session is started, and no message goes to a person. The limits of three and two failures stay. Sessions for scheduled jobs, limited workers and conversations marked for other people are never picked.

# Side-Effects Review — Group: a failing job finds an agent

**Version / slug:** `group-a-failing-job-finds-an-agent`

**Change class:** correction — corrects: observed: reported on 2026-12-27, a scheduled job kept failing and no session of its agent was told, because neither the job nor the settings named one — surface: the one message per outage then goes to a session of the agent that is running

## Summary of the change

`JobScheduler` keeps the order named session, then `scheduler.failureOwnerSession`, and drops those that are not running. When none is left it looks at the running sessions of this computer: job runs, limited workers and sessions marked for other people are left out; sessions without a conversation channel come first, then the one started last, then the name. The awareness guide `job-failure-owner.md` describes it and reaches existing installations with the next update.

## Composition

The single member is upgrades/side-effects/a-failing-job-finds-an-agent.md, with its plain record upgrades/side-effects/a-failing-job-finds-an-agent.eli16.md and its release fragment upgrades/next/a-failing-job-finds-an-agent.md.

## Decision-point inventory

One choice: which running session gets the message. It follows a fixed order and can be read in the code. Nothing is blocked by it.

## 1. Over-block

The picked session may have nothing to do with the job. It can hand the repair to the owner, and it is asked once per outage. A session that somebody named by hand gets the message even if it would not be picked by itself.

## 2. Under-block

When no session runs, nobody is told at that moment: the scheduler writes a warning and tries again with the next notice. Where memory privacy is off, a conversation of another person carries no mark; such conversations are picked last.

## 3. Level-of-abstraction fit

Simplest sound route: the same message, the same record, one more way to find a reader. Starting a session for the repair was weighed; it costs quota for every outage. Asking the person to name a session was weighed too; the agent can find one itself.

## Framework generality

Sessions of every engine are treated the same way; the choice looks at how a session was started and not at its engine.

## 4. Signal and authority

The scheduler already decides that a job has failed too often and sends the message. Only the choice of the reader is added. The message asks for a repair and gives no permission. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No words are compared and no model is asked.

## 5. Interactions

If the message cannot be delivered, that is stored and named under Health as before, and it is tried again with the next notice. The record of the delivery is shared with the notice for the person, so both keep their timing.

## 6. External surfaces

One internal message to one session of the same agent. Nothing goes to a person.

## 6b. Operator-surface quality

No new page and no new message to a person. An outage that a session has accepted stands under Health and no longer under Needs you, as with a named session.

## 7. Multi-machine posture

Each computer looks only at its own running sessions. The machine that holds the lead runs the jobs, so it sends the message.

## 8. Rollback cost

Revert the commit. No stored data changes its form. LIVE: on with the installation.

## Conclusion

A job that keeps failing has a reader as long as one session runs that may take the message. Four cases fail on the old code and pass with the change: a job without an owner reaches one running session, and only once, also after a restart; a named session that is stopped is passed over for the one in the settings; with no session running a warning is written and it is tried again; and on the real server the outage stays under Health after the message was accepted.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One message per outage, as before; a failed delivery waits for the next notice.

## Evidence pointers

tests/unit/job-failure-alert-escalation.test.ts, tests/e2e/job-failure-owner-alive.test.ts. Four cases fail on the old code and pass with the change: a job without an owner reaches one running session, and only once, also after a restart; a named session that is stopped is passed over for the one in the settings; with no session running a warning is written and it is tried again; and on the real server the outage stays under Health after the message was accepted.

## Seen before

- **Searched:** our records, the pull requests and the earlier changes to the message about failing jobs.
- **Found:** the message exists and is sent once per outage, but only to a session that somebody named.
- **Changed:** the same place. The record of the delivery and the limits stay as they are.

## Constitution check

One run, six points. The code stays; the title and the conclusion were made more exact.

- **Judgment within floors (three and two failures):** the limits are older than this change, and it does not touch them.
- **Judgment within floors (one message per outage, also when the session that took it ends before the repair):** the outage stays named under Health until the job succeeds. Asking a second session by itself would need a measure of repair progress; that is a change of its own.
- **Boundaries come from governance (job runs and limited workers are left out):** a job run ends after its one task, and a limited worker may not use the tools a repair needs. The message would be lost there.
- **An agent serves a team (a conversation of another person without a mark, where memory privacy is off):** named above under Under-block. Conversations are picked last, and the message holds only the name of the job, the number of failures and the way to its history.
- **Always a multi-machine entity (only sessions of the computer that runs the jobs):** the session has to repair a job of this computer. A session elsewhere that is named by hand stays the owner in the settings; the next notice tries again.
- **Verify the state (accepting a message is no repair):** right, and the paper no longer says "always". The outage leaves Health only when the job succeeds.

## Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** Read by a non-author on 27 December 2026, code and tests, not run by the reader. When no named session runs, one running session of the owner gets the work, once per outage; a session that serves a conversation is taken last. The state is saved before the letter goes out, so a restart does not send it twice. Two limits are known and accepted: a named session that runs but cannot be reached is not replaced until the next notice, and where memory privacy is off a session carries no mark of whom it serves.
