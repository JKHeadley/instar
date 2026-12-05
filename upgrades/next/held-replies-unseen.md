<!-- bump: patch -->
## What Changed
The silence monitor now observes a rejected conversational Telegram reply even when an earlier acknowledgment already closed the waiting record. It reports an undelivered answer after the existing grace period, coalesces repeated rejections, and settles on a later delivered real reply. The original outgoing check is unchanged.

## What to Tell Your User
If an answer is held by the outgoing message check, Echo can now tell you instead of leaving only an earlier acknowledgment visible. This uses the existing silence monitor where it is enabled.

## Summary of New Capabilities
A rejected reply remains visible to the existing silence monitor until another real reply reaches the conversation.

## Evidence
Unit regression: acknowledgment, rejection, durable reopening, coalescing, release and settlement. Integration: default conversational and automated HTTP sends, native origin destination mapping. Lifecycle: one truthful notice, no engine replay, automation does not close the record, a later delivered reply does.
