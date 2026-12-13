# Side-effects review — an idle Codex session no longer reads busy to the swap work gate

**Date:** 2026-12-11
**Author:** Echo

**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: an idle Codex session read as busy (codex-code-mode-host counted as work), so the swap route refused with session-busy — surface: the swap work gate (SessionManager.checkSessionWorkState via server.ts)

## Summary

In a Codex pane the pane process is Codex itself. Its children are its MCP servers (already baseline) and Codex's resident helper `…/vendor/<arch>/bin/codex-code-mode-host --listen …`, which lives for the whole session. No baseline pattern matched the helper, so SessionManager.computeHasActiveProcesses counted it as work and every Codex session read 'working', idle or not. The swap work gate (SwapWorkGate, through SessionManager.checkSessionWorkState) therefore answered session-busy for every Codex session, and a Codex session could never be moved off a walled account. The swap-ledger record showed the in-flight turn leg true with zero subagents.

The fix adds FRAMEWORK_RESIDENT_HELPER_PATTERNS (one entry, the code-mode host) to baselineProcessPatterns.ts. It is NOT added to BASELINE_PROCESS_PATTERNS. computeHasActiveProcesses gains an optional `extraBaseline` argument (default empty), checkSessionWorkState gains an optional `{ residentHelpersIdle }` option, and only the SwapWorkGate wiring in server.ts sets it. Every other reader keeps today's answer exactly.

## 1. Over-block

None. Nothing new is gated or refused. The swap gate refuses less: an idle Codex session now reads idle there.

## 2. Under-block

The swap gate could now proceed while the code-mode host is executing something with no child process of its own. The gate's other legs still apply (pane footer, subagents), and a tool command Codex runs is a `zsh -lc` child, which is judged before any baseline entry and still reads working. A child the host itself starts is judged on its own command line and still reads working (unit-tested).

## 3. Reaper check: every other consumer, and why each is left unchanged

The shared list and the probe have kill-side readers. If the helper had gone into BASELINE_PROCESS_PATTERNS, these would have changed. Traced consumer by consumer:

- **Reap guard active-process keep (ReapGuard.blockedReason, guard C; used by SessionReaper and by SessionManager's age-limit and idle-zombie kills through terminateSession).** Today an idle Codex session is kept by `active-process`. Under the shared edit that keep would drop. For the SessionReaper the outcome would still be KEEP, because its own transcript probe passes an empty session id for Codex, so the transcript reads unresolved and evaluate() returns `transcript-unresolved` (low confidence). Unchanged here anyway.
- **SessionManager monitor tick, age-limit kill and idle-zombie kill.** Both require IDLE_PROMPT_PATTERNS (Claude Code footer strings) in the pane before the process leg matters, and a Codex pane does not show them (codexIdleReading.ts records the same finding). No new close expected, but this rests on pane text, not on the process tree. Unchanged here anyway.
- **JobScheduler wake reaper (reapStuckRuns).** After a sleep, a job run past twice its expected duration is kept only if hasActiveProcesses reads true; otherwise it is terminated through the reap authority. Under the shared edit an idle Codex job session past that threshold would NEWLY be terminated. This is the concrete reason the change is scoped. Unchanged here.
- **UpdateGate.isSafeIdleJobSession.** An idle Codex job session would newly count as restart-safe and stop holding an update. Unchanged here.
- **SessionRecovery.killForRecovery veto and the context-exhaustion legacy busy check.** An idle Codex session would no longer veto a recovery kill. Unchanged here.
- **SessionManager.isSessionActivelyWorking (stop-at-boundary wait, compaction sentinel re-inject deferral, conversation-move drain sessionQuiet, context-budget idle check).** Its process leg would read idle for Codex, so a stop-at-boundary would stop at once instead of at the deadline, and recovery prompts could be injected. Unchanged here.
- **descendantCpuSeconds (StaleSessionBackstop, SessionReaper cpu-flat relax and busy-orphan flag).** The helper's CPU would no longer be counted. Unchanged here.
- **PresenceProxy tier-3 process filter (server.ts, spreads BASELINE_PROCESS_PATTERNS).** Signal only, never closes a session. Unchanged here.
- **Stand-down drain (standDownDrain.drainProcessShape, MCP_STACK_ROOT_PATTERNS).** The helper is neither in the drain's baseline nor an MCP root, so it still reads working and the drain does not fire for a Codex session (as today). Unit-tested as unchanged.
- **Other callers of checkSessionWorkState (session-pool rebalance, rebalance proof, conversation move gate, Momentum and Chief of Staff inject gates, context-layer fold mid-turn check, fold handoff).** They call without the new option, so they read exactly as today. The rebalance and move readers would otherwise newly move an idle Codex session off this machine. Unchanged here.
- **SwapWorkGate (reactive swap funnel and proactive swap monitor).** The only reader that changes: an idle Codex session now reads idle and can be swapped to another account. The swap itself is the intended action.

Conclusion: at least one consumer other than the swap gate (the job wake reaper) would newly close sessions under a shared-list edit, so the fix is scoped to the swap gate. Widening it to the other readers is a separate change with its own review.

## 4. External surfaces and data

None. No route, config key, file format or message changes. The process probe reads the same `ps` snapshot.

## 5. Rollback

Revert the commit. Nothing is written to disk or config, so there is nothing to undo on a machine. The swap gate returns to reading idle Codex sessions as busy.

## 6. Multi-machine posture

Machine-local. The probe reads this machine's own process table for a session running on this machine. Nothing is replicated, and a machine on an older version keeps the old answer for its own sessions only.

## Class-Closure Declaration

Not applicable to unbounded-self-action: no restart, retry, spawn or notify path is added. The change narrows one read used by an existing gate.

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context), 2026-12-11 18:09 PT. Verdict: CONCUR.
- In-flight Codex work still reads busy to the swap gate:
  - a turn being generated shows the pane footer's interrupt hint, which the footer leg matches before the process leg;
  - a tool call runs in a zsh -lc tool shell, judged before the new exemption;
  - a process the helper starts is judged on its own command line.
- Scoping is exact. None of the ten checkSessionWorkState callers, the hasActiveProcesses readers or the stand-down drain gets the flag; only the SwapWorkGate wiring passes it.
- The reviewer noted one more effect, recorded here: the same work gate also guards an interactive refresh (operator, agent or API). An idle Codex session can now be refreshed, where before it was refused as busy. A refresh resumes the session; it does not close it.
- Known gaps, unchanged by this change and shared with Claude sessions:
  - a Codex subagent still running after the parent turn has ended is not tracked;
  - Codex approval prompts are caught only by the footer, and approvals are bypassed in this setup.
