# A failing job finds an agent: side effects

**Change class:** correction — corrects: observed: reported on 2026-12-27, a scheduled job kept failing and no session of its agent was told, because neither the job nor the settings named one — surface: the one message per outage then goes to a session of the agent that is running

Tier 1. Runtime files: src/scheduler/JobScheduler.ts, src/data/awareness/job-failure-owner.md. Test file: tests/unit/job-failure-alert-escalation.test.ts, tests/e2e/job-failure-owner-alive.test.ts.

- **Harm removed.** A scheduled job can fail again and again without any agent being told. That happens when neither the job nor the settings name a session for the repair. It was reported on 27 December 2026. The job stays broken until a person happens to look.
- **Smallest change.** When nobody is named, or nobody named is running, the scheduler picks one session of the agent that runs on this computer and sends it the message it already sends once per outage. The guide for agents says the same.
- **Left out on purpose.** No new session is started, and no message goes to a person. The limits of three and two failures stay. Sessions for scheduled jobs, limited workers and conversations marked for other people are never picked.
- **Over-block.** The picked session may have nothing to do with the job. It can hand the repair to the owner, and it is asked once per outage. A session that somebody named by hand gets the message even if it would not be picked by itself.
- **Under-block.** When no session runs, nobody is told at that moment: the scheduler writes a warning and tries again with the next notice. Where memory privacy is off, a conversation of another person carries no mark; such conversations are picked last.
- **Failure.** If the message cannot be delivered, that is stored and named under Health as before, and it is tried again with the next notice.
- **Does the server wait?** No. Nothing is read or asked.
- **Layer and authority.** The scheduler already decides that a job has failed too often and sends the message. Only the choice of the reader is added. The message asks for a repair and gives no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer looks only at its own running sessions. The machine that holds the lead runs the jobs, so it sends the message.
- **External surfaces.** One internal message to one session of the same agent. Nothing goes to a person.
- **Rollback.** Revert the commit.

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

## Framework generality

Sessions of every engine are treated the same way; the choice looks at how a session was started and not at its engine.
