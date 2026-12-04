<!-- bump: patch -->

## What Changed

Telegram Reply can carry the original message ID and screened context into the receiving session. Conversation history can keep the ID. Ordinary forum messages follow the usual delivery path.

## What to Tell Your User

When you use Reply in Telegram, your agent can see which message you answered. When safe context is available, it can also see the displayed author and a short quote. If the full screened preview is unavailable, the session sees an omission note with the target ID.

## Summary of New Capabilities

Incoming Telegram messages can carry a native reply reference through supported delivery and recovery paths.

## Evidence

The release requires focused verification on the published candidate and an authorized Telegram user-role canary. Evidence for an earlier candidate does not cover changes made during review.
