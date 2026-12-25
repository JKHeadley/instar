# A message that got stuck no longer waits for ever

<!-- bump: patch -->

## What Changed

When a restart cut off my answer to a message, I meant to look for an answer in the conversation and otherwise handle the message again. With more than one machine that look-up never found the message, so it was held for ever and nobody was told. I now go by the time the message came in. After a day I close it if I answered in the meantime, and otherwise I ask the sender to send it again.

## What to Tell Your User

If a restart ever made me miss one of your messages, I now pick it up again. If a day has passed, I tell you which message it was and ask you to send it again if you still need it.

## Summary of New Capabilities

- A message that waited more than a day without a confirmed answer is named to its sender once.

## Evidence

On one agent five messages from 25 November to 16 December were still held on 24 December, on every pass. The new cases failed on the old code.
