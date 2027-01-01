# A job whose part of the agent is switched off no longer counts as broken

## What Changed

A job whose check asks a part of its own server that is switched off is recorded as **skipped (the part it needs is switched off)**. It raises no alarm and is not shown as late.

## What to Tell Your User

A job that needs a switched-off part of your agent is skipped quietly and says why.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The listed cases show this before the merge. After the installation the session that ordered it looks at one job whose part is off: a skipped time with the new reason and no alarm after three times. The agents that reported it are told where to look. Three cases fail without the change: the switched-off part is recorded once, the saved run stays as it was and only the next time moves; the running server's job list does not call such a job late; and the page has words for the reason. Fourteen further cases, one for each fault that must keep its alarm, pass before and after.
