# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Antigravity sessions and jobs, and Gemini CLI interactive sessions, now run the same two pre-tool guards that Claude Code and Codex sessions run: the dangerous-command guard on every shell command and the external-operation gate on every outside-service call.

- A new built-in hook, `.instar/hooks/instar/engine-pretool-adapter.js`, translates each engine's tool call into the shape the existing guards read, runs the guard for that kind of call, and answers in the engine's own format. It fails closed: any error of its own on a shell or outside-service call is a block. It is installed by `instar init` and rewritten on every update, like the other built-in hooks.
- Antigravity: Instar writes the hook into each account's work home (`.gemini/config/hooks.json`) before every session and job, and at server start for every listed work home. A spawn whose hook cannot be written and verified is refused with a named cause. A hook Instar did not write in that folder is removed and reported, and the existing settings drift check now covers the file.
- Gemini CLI: before every interactive launch Instar checks the merged Gemini settings would run its hook exactly, writes the hook into the launch folder's project settings (keeping everything else in that file, and keeping the file out of commits), marks the folder trusted for that session, and sets the variables the hook reads. If the person's own Gemini settings would stop the hook (hooks switched off, the hook disabled, the folder marked not to be trusted), the session is refused and the reason is named; Instar never overrides those settings. A Gemini session asked to start outside the agent's own folders starts in the agent's home as a fresh session, and the conversation is told once.
- The adapter keeps a metadata-only log (no command text, no arguments). The server reads it and raises one signal per kind of adapter error, unknown tool name, and engine version not yet proven by the live test.
- There is no switch: the guards are a floor, as they are on Claude and Codex.

## What to Tell Your User

When I work through Antigravity or Gemini, the same safety checks now run that already protect my Claude and Codex work: a destructive command is refused, and an action that reaches outside the machine goes through the same approval rules as before. If your own Gemini settings would switch those checks off on a machine, I won't start Gemini there and I'll tell you which setting is the reason; my other engines keep working.

## Summary of New Capabilities

Pre-tool guards on Antigravity (sessions and jobs) and Gemini CLI (interactive sessions), with fail-closed behaviour, a launch check for Gemini settings, drift detection for Antigravity work homes, and signals for adapter errors, unknown tools and unproven engine versions.

## Evidence

- tests/unit/engine-pretool-adapter.test.ts: the real adapter with the real guards and gate against a fake server, both engines: shell deny and allow, MCP name round trip, gate `ask` → deny, unknown and known tools, fail-closed inputs, ES-module package, metadata-only log.
- tests/unit/agyWorkHomeHooks.test.ts, tests/unit/installGeminiHooks.test.ts: the writers, the drift check, the launch-folder decision and each refusal of the Gemini launch check.
- tests/unit/engineGuardHooksRollback.test.ts: the unregistered rollback step for the follow-up rollback release. <!-- tracked: CMT-2710 -->
- tests/unit/EngineGuardSignals.test.ts, tests/unit/engine-guard-hooks-wiring.test.ts, tests/integration/engine-guard-hooks-migration.test.ts, tests/e2e/engine-guard-hooks-lifecycle.test.ts.
- The live proof on throwaway agents (spec section 4.2) runs before merge.
