<!-- bump: patch -->

## What Changed

A brand-new agent now registers the same "before each prompt" hooks that an updated agent has. Before this, setup wrote no entry for them, so a new agent never ran the topic-context hook (which also adds the time to each prompt and lets a user message cut in on a background summary) or the model-tier reconciler until its first update. Setup and the update step now read the list from one shared place, so they cannot drift apart again, and a new test compares a fresh setup with an updated one for every kind of hook. It found nine more registrations that a fresh setup still lacks (listed in the test); those are tracked as a follow-up. Existing agents already have these entries and are unchanged.

## What to Tell Your User

If you set up a new agent, it now behaves like an updated one from its very first message: it knows the time and Telegram topic context right away. You don't need to do anything.

## Summary of New Capabilities

Setup registers every prompt hook, from one shared list used by both setup and update, and a test locks the two together.
