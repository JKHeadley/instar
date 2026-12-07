# Side-effects review: Antigravity parity, batch 1 (five Claude/Codex-only spots)

**Tier:** 1. About 120 lines of source across seven files, plus one new test file. Each fix is small, local and covered by a unit test. Found by a two-reviewer parity scan of the 95 src files that name `codex-cli` but never Antigravity (`.instar/state/handoffs/agy-parity-scan-20261203.md`), and each was verified against the code. Review: round 1 OBJECT (the doctor refusal ignored an explicit `sessions.framework: claude-code`; fixed), round 2 CONCUR (2026-12-03 09:46). Tests: on the Mac Mini, 2026-12-03 10:13, head d45b8f87 (tree b3801a3f, main 79f16491 plus this batch only), three runs and 8 files, 136 tests passed: run A (antigravity-parity-batch1 14, IdentityRenderer 34, renderNonClaudeIdentityShadows 5), run B (frameworkActivitySignals 16, PresenceProxy-standby-honesty 11, recommended-services-second-door-recipe 7), run C (ThreadResumeMap 44, ThreadResumeMap-framework 5). Typecheck: the commit's slot-precheck.
**Change class:** correction — corrects: observed: on an Antigravity-primary agent PresenceProxy never read an idle Antigravity pane as finished (Claude prompt patterns only), the lifeline started a Claude Code doctor for an agent without Claude, threadline resume walked the whole Codex archive for Antigravity threads, the second-AI recipe named Claude as the main door, and the spawn never ensured the agent's AGENTS.md — surface: an Antigravity agent stops standby heartbeats when idle, never starts a Claude doctor, answers thread lookups at once, names its main AI correctly and gets its instruction file

## What changes
1. **`src/monitoring/frameworkActivitySignals.ts`, `src/monitoring/PresenceProxy.ts`.**
   - A new optional field, `FrameworkActivitySignal.isPositivelyIdle`, set only on the Antigravity signal to the existing `agyPaneIsPositivelyIdle`. That function is pinned per fixture in `antigravity-tui-patterns.test.ts`.
   - `detectSessionFinished` uses the field when the framework declares it; otherwise its behaviour is unchanged.
   - Panes showing a permission prompt, a trust prompt or half-typed text still read as not finished, so heartbeats continue while the session waits.
2. **`src/lifeline/TelegramLifeline.ts`.**
   - The doctor guard becomes the exported pure function `doctorSessionRefusal(envFramework, enabledFrameworks, sessionFramework)`.
   - The Codex env refusal is kept word for word.
   - It now also refuses when the enabled-frameworks list is non-empty and lacks `claude-code`, unless the resolved `sessions.framework` is `claude-code`.
3. **`src/threadline/ThreadResumeMap.ts`.**
   - `jsonlExists` returns false at once for a thread whose framework is set but has no probe there (Antigravity, Pi, Grok), instead of walking the Claude, Codex and Gemini layouts.
   - An undefined framework still walks them, as before.
4. **`src/recommended/aiDoors.ts`, `src/recommended/recipes.ts`.**
   - `mainDoor` returns null when the first enabled framework is not a door; an empty list still gives `claude-code`.
   - The recipe's message names the main framework through `FRAMEWORK_DISPLAY_NAMES`.
5. **`src/core/IdentityRenderer.ts`.** `antigravity-cli` maps to `AGENTS.md` (agy reads `AGENTS.md` and `GEMINI.md` as instructions; spec `antigravity-ai-pro-lane.md:756`), with display name "Antigravity".

Framework-id string literals in these files drop from 36 to 32, because the constants from `frameworkFacts.ts` are used instead.

## Behaviour changes to know about
- **Codex-only agents:** a Codex-only agent started without `INSTAR_FRAMEWORK` no longer gets a Claude doctor. That matches the original guard's stated intent ("Codex agents fall back to passive recovery"). The agents on this machine all list `claude-code`, except groky, which is Grok-only.
- **Claude as a second door:** for an Antigravity-, Grok-, Gemini- or Pi-primary agent, Claude is now a second door that the recipe's undo may remove. Before, it was wrongly protected as the "main door".
- **AGENTS.md banner:** the shared `AGENTS.md` banner rendered at init (`renderNonClaudeIdentityShadows`) now lists `antigravity-cli`, as it already lists grok and pi. Membership for an existing agent's file is still limited to the frameworks requested or enabled, or already named in the file.

## Known limit (tracked follow-up)
PresenceProxy passes the agent-wide `agentFramework` (PresenceProxy.ts:1521, :1599), so only Antigravity-primary agents benefit. A Claude-primary agent's Antigravity topic is still read with Claude's patterns. A per-session framework is listed in the parity notes as the next step.

## Not in this batch
These are listed with their reasons in the parity notes:
- the browser-MCP guard for agy's `mcp_config.json`;
- the coherence-critical default model for Antigravity;
- the `reflect`/`route` error text;
- account revocation of the work-home login;
- topic profile resume for Antigravity;
- cross-machine transcript pull;
- origin observation;
- compaction recovery;
- installer doors.

## Signal vs authority
- No new authority. Two existing checks read a more accurate signal: the finished check and the thread transcript check.
- One existing action (the doctor spawn) is withheld in more cases. Withholding it leads to passive recovery, the existing fallback for Codex.

## Risks considered
- **A false "finished" on an Antigravity pane.** The proof requires agy's ready state plus no live activity, and the fixtures cover busy, permission, menu, ctrl-C and exited panes.
- **Doctor withheld for an agent that runs Claude.** Not possible: an agent whose resolved framework is `claude-code`, or whose list includes it or is empty, keeps the doctor. This is tested.
- **Thread short-circuit hits a Codex alias.** The resolver returns `session.framework`, which is typed canonical. No code was found that writes an alias there.
- **Rollback:** revert this commit.

## Class-Closure Declaration (display-only mirror)
Not applicable. This change adds no self-triggered action: no new restart, respawn, spawn, notify, retry or kill emit. It withholds one existing spawn (the doctor) in more cases and corrects two read-only checks.
