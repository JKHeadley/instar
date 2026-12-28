# Scheduled jobs that keep failing no longer ask the owner to act

## What Changed

"Scheduled jobs keep failing" stays under "Health" and no longer appears under "Needs you", whether or not an agent session was told.

## What to Tell Your User

If scheduled jobs keep failing, you still see it under "Health". It no longer stands among the things that need you, because repairing a job is work for your agent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

It was seen on the list on 27 December 2026. How often is not counted. Two cases fail without the change. One reads the rule: also when no agent was told, nothing is asked of the owner. The other runs a real server with an invented job that keeps failing: the entry stands under "Health" and not under "Needs you". A case that was there before shows that an agent session is still told once.
