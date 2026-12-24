# A message still reaches a Telegram topic that restarts seconds after it was sent

## What Changed

A message from one session of the agent to another was refused when the receiving session had restarted after the message was written, even if the same conversation came back a second later. After about five minutes it ended as undeliverable, and the sender had to send it again. Now the next session of the same Telegram topic may take it. Everything else stays refused as before: job runs, sessions without a topic, two possible receivers, a name that meanwhile belongs to another topic, a conversation that is standing down, and messages bound to one exact session. An app conversation has no topic number and is not covered.

## What to Tell Your User

When one of my Telegram topics restarts just after another of my sessions wrote to it, the message now arrives instead of being lost. Conversations in the app are not covered by this yet.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one computer 12 messages ended this way between 2026-12-16 and 2026-12-23, 3 of them on the last morning, each written about one second before the receiver's new session started. The changed function was run on the session records of the two receivers of that morning: both now resolve to the new session. For the 9 older messages the earlier session records are gone, so this could not be shown. New tests cover the restart by name, by topic number and under a new name, each case that stays refused, and one message that is typed once into the next session after a retry.
