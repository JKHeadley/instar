# Two messages stop offering answers that do nothing

## What this is

Instar sometimes tells a person "reply X" or "go to this screen" when nothing is listening for X and the screen does not exist. The person does what they were told and nothing happens. The One Decision Card audit on 2 December 2026 found many of these. This change fixes two of them that need only new wording.

## What changes

1. **Restarting a session from Slack.** Typing "restart" in Slack while the agent was busy got the answer: reply "yes restart" to confirm. Nothing ever read "yes restart", so the restart never happened. Now the reply says plainly that a restart cannot be done from there, and suggests "unstick", which does work.
2. **A paused agent-to-agent conversation.** When two agents kept replying to each other with nothing new, Instar paused the thread and said: say "re-engage" to pick it back up. Nothing listened for "re-engage". That sentence is gone. The notice still says the conversation was paused and with whom.
A third fix from the same audit, about the instructions for arming the runaway-process stopper, ships separately because it changes how installed agents are updated, which takes a fuller review.

## What stays the same

No safety check, permission or decision changes. Nothing that worked before stops working. The deeper fixes for these two (a real restart button and a real way to resume a paused conversation) belong to the shared decision card that the One Decision Card project builds next.

## What you need to decide

Nothing. This is a wording correction inside an approved project.
