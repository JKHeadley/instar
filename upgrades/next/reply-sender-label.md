<!-- bump: patch -->
## What Changed
When one of your agent's sessions sends another a message signed with a name that is no running session on this machine, the receiving session now sees a plain warning in the message header: "sender unverified: no running session is named X". The name is stored and shown exactly as the sender wrote it; the server never changes it. When the message is a reply going back to whoever sent the message it answers, the warning adds "it replies to a message delivered to Y", as a hint only. The sender is still told to set its own session name.

## Why
On 11 December a session running on a Codex subscription signed one reply with the subscription's account name instead of its own session name, because that name appears in its file paths. The receiver had no way to tell the name was wrong, so its answer went to a session that does not exist. The server has no independent proof of who sent a message, so it marks the doubt instead of guessing a replacement name.

## What Stays the Same
Messages signed with a running session's name are unchanged. No message is refused, delayed or relabelled. On any error the message goes out exactly as before, with no warning.

## What to Tell Your User
Nothing needs telling. Your agent's sessions now notice when a message between them is signed with a wrong name.

## Summary of New Capabilities
A message whose sender name is no running session is marked "sender unverified" in the receiver's header, with a hint naming the likely sender when it is a reply.

## Evidence
Unit test tests/unit/message-router-reply-sender.test.ts: an unknown name is stored as given with the marker and the reply hint; the receiver header shows the label unchanged plus the marker and hint; a running name gets no marker; the hint is absent for a reply to a third session, an unknown original or a non-reply; no case changes from.session.
