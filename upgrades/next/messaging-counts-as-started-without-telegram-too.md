# Messaging counts as started without Telegram too

## What Changed

If your agent uses WhatsApp, Slack or iMessage without Telegram, its health page said that messaging had not started. It now says that it has.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two reports in one week, and one each from an agent with Slack and one with WhatsApp. A test runs the new line for each of the three channels alone: messaging counts as started. If all three failed to start, it does not. It also checks that a failed start clears its channel before the line is reached.
