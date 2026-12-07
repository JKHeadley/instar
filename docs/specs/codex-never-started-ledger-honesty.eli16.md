# Codex sessions that never started, and honest message labels (plain-English overview)

## What this is

When a message is sent to one of the agent's Codex sessions, it goes into a small on-disk queue
first and is then typed into the session. On 5 December five things went wrong with that queue
on the Studio, and this change fixes all five.

## What was going wrong

- **A session that never got going stayed stuck.** If a Codex session's very first message was
  typed but never sent, the session never really started. After that, every message to it was
  refused, and messages from other agent sessions never caused a restart. One session refused
  nine messages over eleven hours.
- **A new session's first message waited behind messages it could never answer.** Older
  unanswered messages from a previous session blocked the new session's first message, and the
  queue only types into sessions that have already started. So the session never started.
- **"Delivered" was written for messages that were only waiting.** 46 messages were marked
  "injected into the session" when they were only sitting in the queue, and were never typed.
- **Old queued messages would have been typed days late.** 69 messages, the oldest from 30
  November, were still waiting for sessions that had since been replaced, and would have been
  typed into the new sessions the moment the queue was switched back on.
- **The check that a message was sent gave false alarms.** It looked for the first 40 characters
  of the message, but agent messages all start with the same line of `━` characters, and Codex
  shows sent messages with the same symbol as its input line.

## What changes

- A Codex session that has clearly never started is restarted once, keeping its conversation,
  and at most once every six hours under the same name, so it cannot restart in a loop.
- A brand-new session's first message no longer waits behind messages from an earlier session,
  as long as nothing is being typed into that session right now.
- A message that is only queued is recorded as "queued for the session, not typed yet" instead
  of "injected".
- A queued message from more than 15 minutes before its session restarted is closed instead of
  typed, with one line in a log naming it. Messages from the last 15 minutes are still typed.
- The send check skips the shared banner line and only looks at the live input line.

## Safeguards

- Nothing new is deleted: closing a stale message uses the same "could not be delivered" state a
  message gets when its session is gone, and each one is written to a log.
- If anything is being typed into a session, the first message still waits its turn.
- If a session's start time cannot be read, nothing is closed.

## What a reader needs to decide

Nothing; this corrects defects seen on 5 December. Reverting the change puts the old behaviour
back; only the stale messages it already closed stay closed.
