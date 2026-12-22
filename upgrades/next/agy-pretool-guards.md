# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Antigravity sessions and jobs now run the same two pre-tool guards that Claude Code and Codex sessions run: the dangerous-command guard on every shell command and the external-operation gate on every outside-service call.

- A new built-in hook, `.instar/hooks/instar/engine-pretool-adapter.js`, translates the engine's tool call into the shape the existing guards read, runs the guard for that kind of call, and answers in the engine's own format. It fails closed: any error of its own on a shell or outside-service call is a block. It is installed by `instar init` and rewritten on every update, like the other built-in hooks.
- Instar writes the hook into each account's work home (`.gemini/config/hooks.json`) before every session and job, and at server start for every listed work home. A spawn whose hook cannot be written and verified is refused with a named cause. Any other hook in that file is kept; a file Instar cannot read is saved beside the new one.
- Text the agent types into a running command, and a workflow script it hands to the engine, are read by the dangerous-command guard too.
- A project folder with its own Antigravity pre-tool hook runs as usual. Such a hook can change a command after the guards have read it, as on Claude.
- A new account folder gets Instar's tool servers from its first session. Antigravity leaves an empty server list there on its first start, which Instar refused to read.
- The adapter keeps a metadata-only log (no command text, no arguments). An engine version the live test has not covered is reported to the agent once and blocks nothing.
- There is no switch: the guards are a floor, as they are on Claude and Codex.
- Gemini CLI is unchanged. Its interactive sessions still run without these two guards.

## What to Tell Your User

When I work through Antigravity, the same safety checks now run that already protect my Claude and Codex work: a destructive command is refused, and an action that reaches outside the machine goes through the same approval rules as before.

## Summary of New Capabilities

Pre-tool guards on Antigravity sessions and jobs, which block a call when a guard cannot answer, and a report when an engine version is not yet proven.

## Evidence

- tests/unit/engine-pretool-adapter.test.ts: the real adapter with the real guards and gate against a fake server: shell deny and allow, MCP name round trip, gate `ask` to deny, unknown and known tools, fail-closed inputs, ES-module package, metadata-only log.
- tests/unit/agyWorkHomeHooks.test.ts and tests/unit/engine-guard-spawn-path.test.ts: the writer, a refused spawn, and an unproven version that blocks nothing.
- tests/unit/engine-guard-hooks-wiring.test.ts, tests/integration/engine-guard-hooks-migration.test.ts, tests/e2e/engine-guard-hooks-lifecycle.test.ts.
- docs/specs/reports/engine-guard-hooks-agy-live-proof-2026-12-21.md: the live proof on a throwaway Antigravity agent, version 1.5.21, of an earlier and stricter version of this change.
