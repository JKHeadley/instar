<!-- bump: patch -->
# An agent without any online backup says so once a week

## What Changed

An agent that has no online backup at all now tells its owner after three days, and then once a week. The owner can answer with a yes or a no: a yes starts the setup of a private copy, a no ends the reminder for good.

## What to Tell Your User

If your agent has no online backup, it now tells you, once a week, until you set one up or say that you do not want one.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The tests let the days pass: quiet for three days, then one message, one more after a week, and an end when the owner says no, when an online place is connected, or when a copy has arrived. A restart neither repeats a message nor starts the days again.
