<!-- bump: patch -->
## What Changed
After a restart, Instar checks which engine is running before choosing how to submit messages. Before, a conversation whose session restarted on a different AI engine under the same name kept the old engine's answer until the server restarted.

## Why
After the Chief of Staff moved from Claude to Codex, messages were typed into its Codex input box without being sent, and a silence notice blamed a Claude sign-in that the session no longer used.

## What Stays the Same
Sessions that keep their engine behave exactly as before. Nothing about accounts, sign-ins or message content changes.

## What to Tell Your User
If a conversation was moved to another AI engine, it is now handled as that engine after its session restarts: messages are submitted the way that engine needs, and a notice about a silent conversation names the engine it really uses.

## Summary of New Capabilities
None; this is a correction.

## Evidence
Unit test tests/unit/engine-cache-respawn.test.ts: an engine change under the same session name is read after the session is created again, other sessions keep their remembered engine, and a failed create still forgets the old value.
