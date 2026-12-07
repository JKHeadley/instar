# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

`instar reflect` and `instar route` now find an engine for their internal checks the way the server does. Both commands asked only the agent's own framework. On an agent whose framework never serves Instar's internal checks (Antigravity, by Google's terms; Grok, by its unobservable usage pool), that was always "no provider". `reflect` then told the person to install the Claude CLI, even on an agent that does not run Claude.

- `src/core/internalCommandProvider.ts` gives both commands the server's own fallback list (`internalFallbackCandidates`), decided by the agent's own engine, never by `route --framework` or `INSTAR_FRAMEWORK`.
- The server's rules apply to every step:
  - Claude is never built while the agent forbids it (`isCodexOnly`), even when Claude is the engine asked first.
  - Claude is never a widened door, and never a hidden default for an Antigravity or Grok agent.
  - A widened Pi door on an Antigravity agent runs only on a pinned non-Anthropic model.
- A fallback engine is built the way the server builds it: Claude on the fenced Claude binary, any other engine on its own detection.
- The server's internal Gemini key is not a route for these commands: it accepts only owner- or agent-authored text, and these checks read job output or a task description, so it refuses them on the server too. The Antigravity message says so.
- The agent's own engine is read from its config file and engine list, never from the session's INSTAR_FRAMEWORK, so running these commands inside another engine's session no longer changes which engines are tried.
- One rule for both commands and every engine: an agent whose own CLI is missing now falls back to its other enabled engines, where both commands used to fail. When the engine asked first builds, nothing changes.
- When nothing serves, the message fits the engine and the command. Claude keeps each command's existing text. No message tells a non-Claude agent to install Claude or promises a setup.

## What to Tell Your User

If you run me on Antigravity, my reflection and task-routing commands now use another AI I have available for their quick checks, instead of failing and pointing you to Claude.

## Summary of New Capabilities

`reflect` and `route` work on Antigravity- and Grok-primary agents with a second engine on the machine, and say honestly what is missing when none can serve.

## Evidence

- tests/unit/internalCommandProvider.test.ts: the chain and its real wiring, including that a forbidden Claude is never built, a throwing sign-in check skips only its engine, there is no Claude default for Antigravity or Grok, widening follows the agent's engine, the exact Pi model, fallback binaries, and every message.
