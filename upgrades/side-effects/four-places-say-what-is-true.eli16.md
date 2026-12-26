# A reminder, an abilities list, a restart and a health report say what is true

**Change class:** correction — corrects: observed: a short session was told it had dismissed hundreds of scope checks because the count was shared across sessions; the abilities list named storing, linking and replacing memories but did not name the existing way to remove one; a January job that had never run was started in December as a missed one; reported on 18 December 2026, and shown again on 25 December with made-up stores: after a job had finished well, the health report still said for up to 30 minutes that it "remains failed" — surface: src/core/PostUpdateMigrator.ts and src/server/CapabilityIndex.ts and src/scheduler/JobScheduler.ts and src/scheduler/JobScheduler.ts

These four small changes are tested together. Two of them touch the same file, in functions that have nothing to do with each other.

When your agent pauses to check the scope of its work, it still sees how many actions it took in that session and the same questions. The reminder no longer says that the agent dismissed checks that were shown to other sessions.

The abilities list now says how an agent can remove a stored memory. The operation already existed, but it was missing from the list agents read. The new sentence says that the memory and its links go for good and points to replacement as the other way. Nothing is deleted by this update.

A job you set up for a later month no longer starts early because the service was restarted. The scheduler now also checks whether its first date has come at all. If not, the job waits. Jobs that really missed their first date are still caught up.

If a scheduled job had failed and the message about it could not be sent, the health report listed the job as failed, and that line stayed for up to 30 minutes after the next good run. Now it goes as soon as the job has finished well. When you are told about failures has not changed.

To undo all four, revert the change.

## The scope reminder no longer blames one session for a shared count

On 21 December 2026, an agent working in a short session received a reminder to step back and check the scope of its task. The reminder also said that the agent had dismissed hundreds of earlier checks. The session could have received that message even if it had never dismissed a single check.

The reminder draws on two counts. One tracks how many actions the current session has taken without reading design documents. The other counts the reminders of all sessions in the same project folder. That second number goes up when a reminder appears. It cannot tell us which session saw each reminder or what the agent did in response.

The correction removes the sentence that attributed the shared number to the current session. The agent still sees its own action count and the questions that help it check the work against the original request. Once the shared count reaches three, the same general warning still appears. The reminder pauses work at the same point as before, and the correction leaves saved records alone.

To undo the change, revert it.

## The abilities list names how a stored memory is removed

On 23 December 2026 at 12:01 UTC, a memory maintenance run needed to remove a stored entry. The service already had a route for that operation, but the answer that lists an agent's abilities did not mention it. The same answer described how to store a memory, search it, connect it and replace it, while leaving out the way to remove it. The omission was still present in the live answer on 25 December.

The correction adds one sentence to the semantic entry in the abilities list. It names the existing DELETE /semantic/forget/:id route and explains in ordinary words that the operation removes the memory and its links for good. It also points to supersede when the desired action is replacement. The route, its permission checks, retention behavior and maintenance code are untouched.

One registry case reads the real semantic entry and requires both the existing supersede description and the new deletion description. The old list fails that case because it lacks the deletion sentence. Nothing is deleted by this change, and no count of stored memories is included.

To undo the change, revert it.

## A job whose first date is still ahead is not started as a missed one

On 25 December 2026 a job that was meant only for the mornings of 2 to 8 January was started right away. It had been created the day before and had never run. The reason given was that it had been missed, and the same answer named 2 January as its next date.

This happens when the scheduler starts. It then looks for jobs that should have run while it was away. For a job that never ran it asks only one question: has the job been known for longer than the time between two of its runs? The January job runs daily once January has come, so that time is one day. On Christmas Day it had been known for longer than a day and looked missed, although its first morning was still a week ahead.

The question stays, and a second one is added: when was the first run after the day the job became known? If that date is still ahead, the job is left alone. If it has passed, the job is caught up as before. Jobs that ran before, repeated tries and the order of missed jobs are not touched, and there is no new setting.

Three new cases check this with a made-up date and start no real job. A January job in December is left alone. A daily job that missed its first morning is caught up. The same January job is caught up when its first morning has passed. The three older cases stay word for word.

To undo the change, revert it.

## A job that has recovered is no longer reported as failed

The agent has jobs that run by the clock, like a caretaker with a round through the house. If a job fails several times, the agent tells you. If that message cannot be sent, for example because the connection is down, the agent writes into its health report: this job remains failed, and nobody could be told.

Then the job runs again and everything works. The agent throws the old message away, because nothing is wrong any more. But the line in the health report stayed. For up to half an hour it said that the job remains failed, although it had just finished well. Whoever looked at the report saw a problem that was over.

Now the line goes as soon as the job has really finished well. "Really" matters here. A job that has only been started, was skipped or waits for a free place has not shown that it works, so the line stays. In the history the line is kept, with the time at which it was over. When you are told, and how often, does not change.

To undo the change, revert it.
