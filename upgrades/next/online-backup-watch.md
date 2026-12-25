# I tell you when my online backup has stopped

<!-- bump: patch -->

## What Changed

Every hour my server checks whether the online copy of my state still arrives. When the last copy is older than 24 hours, I write one message in our main conversation. When it works again, I write one more. Nothing in between.

## What to Tell Your User

If my online backup stops for more than a day, you will hear it from me once. There is nothing you need to set up or do.

## Summary of New Capabilities

- One message when the online backup has stopped for a day, and one when it works again.

## Evidence

On 24 December an agent's online backup did not run, and it was found by hand. The new cases use real repositories and the real delivery gate: a copy that is a day late is told once, an agent with nothing new is not reported, and a computer that was switched off raises no false alarm.
