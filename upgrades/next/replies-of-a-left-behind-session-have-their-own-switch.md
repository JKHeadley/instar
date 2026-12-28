# The check for replies of a left-behind session has its own switch

## What Changed

The check that holds back a second answer of a left-behind session has its own switch, monitoring.standDown.holdLeftoverReplies. It is delivered off. Each held reply leaves one row in the log.

## What to Tell Your User

Nothing changes until you decide it. If you want second answers after a move to be stopped, your agent can switch this one check on, and off again at once.

## Summary of New Capabilities

An agent can hold back only the second answer of a session that was left behind after a conversation moved: monitoring.standDown.holdLeftoverReplies. It is delivered off, for every agent.

## Evidence

No request more than before. The setting is read from the settings file at each reply. No model is asked. Twenty-one cases fail without the change. They show the check at work without the older stand-down, one row for each held reply, and the next reply going out after switching off. Six more cases, on an agent with the switch on, show that a reply goes out whenever something is not known.
