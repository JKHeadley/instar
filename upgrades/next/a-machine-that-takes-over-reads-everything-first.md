# A machine that takes over reads everything in first

<!-- bump: patch -->

## What Changed

Before a standing packet is built, `UserCorpus.readIn` lists every waiting message of the conversation, not one page. When one page is not enough, the newest page is listed next, then the rest from the watermark on. The limits are 50 pages and one second. If they are reached, the packet says how many messages are missing, and the next build goes on.

## What to Tell Your User

If another of your computers takes over a conversation, my first session there now has read your earlier messages in. Only if there are very many of them is a middle part missing at first; then I am told so, and it follows with the next session.

## Summary of New Capabilities

None. It happens by itself.

## Evidence

`tests/integration/context-layer-standing-packet.test.ts`: with many messages waiting, the first packet has the oldest, a middle and the newest lasting message; cut short by its time it has the newest and says how many are missing.
