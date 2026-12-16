# Side-Effects Review — a session name reused under another engine is read afresh

**Version / slug:** `engine-cache-respawn`
**Date:** `2026-12-15`
**Author:** `Echo Bugs`
**Second-pass reviewer:** `Echo Identity and Security Levels`
**Change class:** correction — corrects: observed: 2026-12-15 the Chief of Staff session moved from Claude to Codex under the same tmux name; its injected messages sat unsent in the Codex input box and the silence notice blamed a Claude sign-in — surface: messages to a session that changed engine are submitted, and its silence notice names the right engine

## Summary of the change

Tier 1, 2 files plus records, about 10 lines of product code. `SessionManager` remembers each tmux session's engine by name (`sessionFrameworkCache`, read from the session's `INSTAR_FRAMEWORK` tmux variable) and only the `/route` switch ever forgot it. A session started again under the same name on another engine kept the old answer for the life of the server. `runBoundedNewSession`, the single path through which every tmux session is created, now forgets the remembered engine for that name before creating it, so the first lookup reads the new session's own value. Files: `src/core/SessionManager.ts`, `tests/unit/engine-cache-respawn.test.ts`. Effort: one build, no review rounds yet.

Observed effect of the old behaviour (server started 20:58 PT; the Claude Chief ended at 20:59 PT, after the server had remembered it; the Codex Chief started at 21:55 PT under the same name): each message was pasted with Claude's steps (one Enter after 500 ms, where Codex needs 1.5 s and a second Enter), no Codex stuck-draft marker was recorded so the stuck-input sentinel and the injection check never looked for it, and the never-silent watcher read the Claude sign-in in a Codex home (`loggedIn=false`) and told Justin the Claude sign-in had run out.

## Decision-point inventory

- Engine lookup for a tmux session (`getSessionFramework`): unchanged logic; only when the remembered value is dropped. *(invariant: a lookup that reads the running session's own tmux variable; no judgment involved)*

## 1. Over-block

No issue identified. Nothing is refused; the change only drops a remembered value.

## 2. Under-block

A session whose engine changes without a new tmux session (not a path instar has) would still be read from memory. A tmux session created outside `runBoundedNewSession` is not covered; every creation site in `SessionManager` uses it (four sites), and the `/route` kill keeps its own clear.

## 3. Level-of-abstraction fit

The cache belongs to `SessionManager`, and session creation is the one moment a name can change engine, so the clear sits at the single creation funnel rather than at each caller that restarts or moves a session.

## 4. Signal vs authority compliance

No decision authority added or changed. This corrects the input (the engine) that existing paths already use.

## 4b. Judgment-point check

None: no new decision.

## 5. Interactions

The first lookup after a create costs one `tmux show-environment` call (2 s bound), as on a fresh server; later lookups are remembered as before. Consumers that read the engine (inject submit steps, stranded-draft marker, verifyInjection prompt glyph, never-silent `sessionFacts`, sentinel wiring) now receive the running session's engine. The `/route` path's own clear stays and is now redundant but harmless.

## 6. External surfaces

User-visible only as a fix: messages to a session that changed engine are submitted, and the silence notice names the engine actually running. No API, config or message format change.

## 7. Multi-machine posture

machine-local BY DESIGN: the cache describes tmux sessions on this machine's tmux server.
machine-local-justification: hardware-bound-resource — a tmux session and its environment exist only on the machine that runs it.

## 8. Rollback cost

A revert restores the old behaviour; no state, config or migration involved. A server restart also clears the cache by itself.

## Conclusion

Safe, small correction at the one place sessions are created.

## Seen before

- Searched: "framework cache tmux session respawn", "sessionFrameworkCache", "codex message stuck in input box" (seen-before.mjs: memory, Chief rulings, handoffs, merged and open changes, failure log; 2026-12-15)
- Found: (searched 2026-12-15) the `/route` switch added `clearSessionFrameworkCache` for exactly this risk, on its own path only. Codex stuck-draft recovery (stranded-draft markers, StuckInputSentinel) exists and works once the engine is read right.
- Differs: this moves the clear to session creation, so every restart and engine move is covered, not only `/route`.

## Second-pass review (if required)

**Reviewer:** Echo Identity and Security Levels independently reviewed 6e744105 (tree 061c0212) on December 15 and approved the Tier 1 correction: all four creation sites pass the same name to the synchronous helper; dropping only that entry before the attempt covers successful and timeout-confirmed creation and keeps the existing error path; it restores existing engine-specific behaviour and adds no authority or capability. Reproduced stale Claude on the parent and fresh Codex on the head with the extracted methods and a simulated tmux. Noted: a failed environment lookup can still remember an unknown result, as before this change.

## Evidence pointers

- `tests/unit/engine-cache-respawn.test.ts`: a name created again after an engine change reads the new engine; a running session keeps its remembered engine with no tmux call; only the created name is forgotten; a failed create still forgets it and keeps its error; a bare prototype call without the cache does not throw.
- Live evidence: session record `2473a36f` (codex-cli, started 2026-12-16T05:55:49Z) and tmux `INSTAR_FRAMEWORK=codex-cli`, while never-silent incident `nsi-1cf587e2665c` recorded framework `claude-code`.
