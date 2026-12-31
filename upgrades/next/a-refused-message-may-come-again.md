# A refused message may come again

## What Changed

A Telegram message that a session refused for certain no longer counts as delivered. If it is sent again, it arrives.

## What to Tell Your User

If your message could not be handed to your agent and is sent again, it now arrives instead of being taken for a repeat.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Shown in tests on 29 December 2026: on that day's main branch a refused message that came again was answered as delivered, and nothing was typed. Not seen in daily use.
