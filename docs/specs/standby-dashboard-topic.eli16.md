# One Dashboard topic, owned by the lead machine: plain-English overview

## What this is about

An Instar agent can run on several computers at once. One of them leads and talks to
Telegram; the others stand by, ready to take over. In the Telegram group there is one
"Dashboard" topic, where the agent pins the link to its dashboard.

## What was wrong

When a standby computer started, it also tried to make sure a Dashboard topic existed.
On the M5 that went wrong twice over: it did not know the group's Dashboard topic, so it
tried to make a new one, and it had no Telegram key at all, so Telegram refused with a
"not found" error.

Had it had a key, it would have made a second Dashboard topic and pinned its own link
over the real one. And with no key, if the M5 ever took the lead, it could not send any
Telegram message, and nothing would have warned anyone until that moment.

## What changes

- Only the lead computer creates, checks or renames the Dashboard topic. A standby does
  not touch it, even when it has a working key.
- No computer calls Telegram without a key; it reports why instead.
- When a computer starts without a Telegram key, it says so straight away: "if this
  machine takes the lead it cannot send any Telegram message". The missing key is then
  visible long before it matters.

## What does not change

How the key gets onto each computer. That is handled separately by the people who own
credentials.
