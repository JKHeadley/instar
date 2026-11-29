## What Changed

A throwaway agent no longer sends feedback reports to the maintainers. Throwaways are agents in a temporary folder, agents made with an expiry (`instar init --expires-in`), and test deploys under `.instar/test-deploys/`. They already refused auto-start and scheduled jobs, but feedback forwarding stayed on. On 29 Nov a six-hour test deploy sent an error report to the real feedback address two minutes after it started. Forwarding is now off for these agents unless their config sets `feedback.allowOnThrowawayAgent: true`. Reports are still saved locally.

## What to Tell Your User

Test and throwaway agents no longer add their reports to the real feedback queue, so the feedback the maintainers work through comes from real agents.

## Summary of New Capabilities

`feedback.allowOnThrowawayAgent: true` lets a test agent that needs it forward feedback on purpose.
