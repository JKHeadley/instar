<!-- bump: patch -->
# A scheduled job that keeps failing is reported to the agent session that can repair it

## What Changed

When a scheduled job failed three times in a row, the scheduler wrote one notice for the person. Such notices are quiet by default, so nobody saw it, and "Scheduled jobs keep failing" later stood on the person's Needs you list although only an agent could repair it. Now one agent session gets one message per outage: the owner the job names with the tag `owner:SESSION`, otherwise the session in the new setting `scheduler.failureOwnerSession`. Once a session has the message, the row asks nothing of the person any more and stays visible under Health. While no session was reached, the row stays on the list as before, and the message is tried again with the next notice.

## What to Tell Your User

A scheduled job that keeps failing now goes to the agent that can repair it. You see it on your list only if no agent could be reached.

## Summary of New Capabilities

- A job can name its owner session with the tag `owner:SESSION`.
- `scheduler.failureOwnerSession` names the session for all other jobs. It is empty until someone sets it; then nothing changes.
- `GET /health` carries `jobFailuresNoAgentTold` when a part of the failures already reached an agent session.

## Evidence

On 25 December 2026 a scheduled check broke. Its notice was written after the third failure and filed quietly. An agent found the failure only by looking at the owner's list.
