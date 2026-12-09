# Side-Effects Review — session hooks send the agent token on their server calls

**Version / slug:** `session-hook-calls-send-auth`
**Date:** `2026-12-09`
**Author:** `echo (echo-gap-fixes-go-live); patch drafted by echo-burn-ladder-observer`
**Second-pass reviewer:** `echo-bugs-codex-sessions-refuse-agent-me (peer session), 9 Dec 2026 00:10 PT, CONCUR at f99904dc`
**Change class:** `correction — corrects: observed: the session-start and compaction-recovery hooks called /topic/context, /scope-coherence/reset and /capabilities with no Authorization header, got 401 and swallowed it, so sessions started without their conversation's recent messages (reproduced 9 Dec 00:06 PT on the Studio) — surface: the session-start and compaction-recovery hook text rendered by PostUpdateMigrator`

## Summary of the change
The rendered session-start hook resolves the agent token the same way its other calls already do (`INSTAR_AUTH_TOKEN` first, then a string-guarded read of config.json), and, last, the vault through `.instar/scripts/secret-get.mjs`, because a vaulted agent keeps only a marker in config.json. It sends the token as a curl header on three calls: the topic context read (`?recent=30`), the scope-coherence reset and the capabilities read. The compaction-recovery hook does the same for its capabilities read and its awareness token. Its topic briefing and topic context reads no longer fall back to an unauthenticated call when no token resolves (that call could only be answered 401); the context-not-loaded line is printed instead. When a topic context read returns nothing usable, each hook now prints one plain line telling the session that its conversation context did not load and how to read it, instead of printing nothing. Built-in hooks are always overwritten on update, so existing agents receive this through the normal update path. Harm prevented: every new or recovered session works without its conversation history and does not know it, so it can send a person a reply that ignores what was just said.

## Decision-point inventory
None. The hooks only add a header and an informational line; nothing is gated.

## 1. Over-block
No issue identified. Nothing is refused; a call that already worked is unchanged.

## 2. Under-block
If neither the environment, config.json nor the vault yields a usable token, the calls still get 401; the new line then tells the session its context did not load.

## 3. Level-of-abstraction fit
The fix is in the hook text, where the calls are made, and follows the token resolution the same hooks already use for a dozen other calls.

## 4. Signal vs authority compliance
Signal only.

## 5. Interactions
The token is only ever a curl header; no echo or printf names it (the unit test checks this). The vault read is the same `secret-get.mjs authToken` call the agent's own scripts use; its output is captured into a shell variable, never printed, and its errors go to /dev/null. The scope-coherence reset now actually runs at session start, which is what the hook always intended.

## 6. External surfaces
None outside the machine: all calls go to localhost.

## 7. Multi-machine posture
Machine-local by design: each machine's hook calls its own server with its own token. No new state.

## 8. Rollback cost
One revert; the next update rewrites the hooks.

## Class-Closure Declaration
- **Class:** unbounded-self-action
- **Closure:** n/a — the hooks make one-shot calls at session start and compaction recovery, each once per hook run and capped at 2 seconds; nothing retries, restarts, respawns or loops. The scope reset that now succeeds is the same single call the hook always made.

## Second-pass review
**Reviewer:** echo-bugs-codex-sessions-refuse-agent-me (a peer session, not a subagent of the author), harm-only. CONCUR at f267b1e0 (00:08 PT, message 0b77fee1) CONCUR at 20b1607a (00:09 PT, message ec8a5c02), and CONCUR at the exact final tree f99904dc, which adds --max-time 2 to the three session-start calls (00:10 PT, message b347ad22). Checked: the token reaches only short, time-capped curl -H arguments; secret-get.mjs takes only the script path and the name in argv, writes the value once to stdout (captured), cannot prompt; no echo or printf names a token; dropping the unauthenticated compaction calls removes only 401 answers. Noted, not a harm: the scope reset clears one machine-wide key, so another live session may miss one scope nudge.
