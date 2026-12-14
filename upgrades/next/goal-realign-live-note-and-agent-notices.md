<!-- bump: patch -->
## What Changed
Fewer cards that are not yours to act on, and a gentle nudge for drifting runs. Three kinds of notice that an agent can deal with itself no longer become Attention items for you: a lost sign-in under a running session, a Gemini capacity block, and (when switched off with `monitoring.burnDetection.notify: false`) the token-burn alert. Agents still see them in their own health record. Separately, the goal check for long runs can now, when switched to live, leave a short note inside a run's own session if the run seems to be drifting from what was asked. It never messages you. One thing to know: before this update the live setting was ignored, so an agent whose settings already say `monitoring.goalRealignment.dryRun: false` starts leaving these notes after the update without a new decision. The note only ever goes to the run's own session.

## What to Tell Your User
You get fewer cards that are not yours to act on: a lost sign-in under a running session and a Gemini capacity block now go to your agent, which fixes them itself.
