# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Supervised practice folds now read the complete handoff from the Claude Code transcript. They recognize the wrapper Claude Code adds to long pasted requests and check that the reply belongs to the exact request. A new message in the Telegram topic ends the practice fold and releases its restrictions before the conversation continues.

## What to Tell Your User

If your conversation is taking part in a supervised practice fold, you can send a Telegram message to return to normal conversation. Practice folds measure how well a shorter context would work and do not replace the context in use.

## Summary of New Capabilities

- Practice folds recognize wrapped Claude Code requests and wait for the complete, linked reply.
- A new Telegram turn can end a running practice fold and proceed with normal tools and replies.

## Evidence

The focused tests cover wrapped requests, exact text and transcript parent matching, and release of the practice restrictions when the next Telegram turn starts. The supervised Studio rerun is pending.
