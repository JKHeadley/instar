<!-- bump: patch -->
## What Changed
Three replies no longer promise something the agent does not do. In Slack, a person who is not registered used to be told "I've flagged an admin to set you up", but nothing notified an admin; the reply now says an admin can register them. In Slack, a protected request that looked out of character used to be answered with "I've sent a confirmation to your known Telegram; once you confirm there, I'll proceed", but no confirmation was sent and nothing would have carried the request out afterwards; the reply now says the agent is not acting on it from that message. In WhatsApp, /stop used to reply "Your data will no longer be processed", but it only deletes the consent record: stored messages are kept, and where consent is not required (the setting setup writes) the next message is processed as before. The reply now says only that the session stopped and consent was revoked.

## What to Tell Your User
Some automatic replies in Slack and WhatsApp promised things that did not happen, such as "I've told an admin" or "your data will no longer be processed". Those promises are gone, so people messaging your agent are told only what it actually does. You do not need to do anything.

## Summary of New Capabilities
No new capability. Three reply texts were corrected; no behavior changed.

## Evidence
Read from main at 9652a7e0: the Slack gate's reply text is only posted back to the channel (src/messaging/slack/SlackAdapter.ts:1841-1847) and recorded to the permission ledger (src/permissions/SlackPermissionObserver.ts:61-69); no code reads the step-up channels or the unregistered verdict to send anything. WhatsApp /stop calls revokeConsent, which deletes only the consent record (src/messaging/shared/PrivacyConsent.ts:115-120); setup writes requireConsent false (src/commands/setup.ts:2538), under which hasConsent is always true (PrivacyConsent.ts:64). Unit tests now assert the three false phrases are absent.
