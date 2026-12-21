<!-- bump: patch -->

## What Changed

The emergency-stop check's backup model now runs on a signed-in Codex account. Before, it never named an account, so it was refused every time.

## What to Tell Your User

When the first model was unsure whether a message asked the agent to stop, a backup model was supposed to decide. That backup never ran, so about one in eight checked messages got no stop decision. It now runs on one of your Codex accounts, chosen the same way as other background checks, and decides those messages.

## Summary of New Capabilities

The emergency-stop backup judgment runs on a picked Codex subscription account, skipping accounts held for a device limit.
