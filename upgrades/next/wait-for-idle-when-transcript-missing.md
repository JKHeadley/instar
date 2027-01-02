# A working session is no longer repaired or restarted while its transcript link is missing

## What Changed

A live session whose work state is working, indeterminate or unreadable is now held with capture-unavailable-busy instead of entering missing-transcript repair. For a missing transcript, the runtime also acquires the per-session injection lock and rechecks idle state, session identity, delivery identity and missing capture before emitting a repair request, spending a clear attempt or starting a respawn.

## What to Tell Your User

Your agent sessions are no longer interrupted or restarted during a long turn just because a server restart cleared the link to their transcript. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before the change, the planned checks fail on their assertions across four areas: holding a busy turn when both capture and input reads have failed repeatedly; waiting through repeated working, indeterminate and unreadable work-state readings before recovering once idle, and resetting the missing-capture count when the transcript returns during work; skipping the repair request, queue-off report, input clear and session restart whenever work resumes, capture returns, the session changes or the delivery changes during the locked read; and keeping a working delivery out of repair on the project route while the durable queue is off. The added checks use invented session, delivery and prompt values across the pure release function, the S10 runtime and the project route. They cover working, indeterminate and unreadable work states, transcript restoration while busy, locked races for work resumption, capture restoration, session replacement and delivery replacement across queue-off reports, clears and restarts, and check that no repair request, clear key, requeue or respawn occurs while busy or after a race.
