# Side-Effects Review — Codex running-model mismatch

**Version / slug:** `codex-running-model-mismatch`
**Date:** `2026-12-11`
**Change class:** capability — ladder: not applicable: an owner decision moves the frontier Codex model to gpt-6.3-astra with an older-tool fallback, and a read-only report plus a launch setting keep a session on its model, there is no switch to stage

**Stacked on the Astra car (codex-astra-63-frontier); lands after it.** That car's files are unchanged underneath this one. The launch-argument part needs it, because only Codex 0.177.x's strict config parser proves the new setting, and the Astra car carries the real-tool contract test.

## Summary of the change

The session monitor reads the model from the newest usable Codex turn or settings record in the rollout tail. It compares the observation with the launch record and the model resolved for the topic profile. A mismatch goes to the existing degradation channel, where the health job classifies degradation reports as recoverable.

### Part 2: hide the rate-limit model nudge at launch (Chief's ruling, same harm)

Near an account's usage limit, Codex offers to move a running session to a smaller model ('Approaching rate limits ... Uses fewer credits for upcoming turns / Keep current model'). Anything typed into the pane can answer it, and an answered switch stays for the life of the session. src/core/frameworkSessionLaunch.ts now passes `-c notice.hide_rate_limit_model_nudge=true` in both the interactive and the headless Codex launch, the same choice as 'Hide future rate limit reminders about switching models'.
- Codex 0.177.3's strict parser accepts it. Checked offline with an empty Codex home: the real launch arguments reach 'Not logged in' (headless) and 'stdin is not a terminal' (interactive), while an invented key in the same position is refused. Older versions ignore unknown keys.
- The automatic switch ('Automatically switched to <model> due to usage limits', possibly the features.step_model_switching flag) is deliberately NOT changed here; its effect is unverified. The running-model check above reports it if it still happens, and that report is the evidence for any later change.
- Tests: the golden launch table (four interactive and three headless Codex entries), a launch test that both modes carry the setting before the prompt, and the real-tool contract test, which asserts that the setting is present in the arguments the real parser accepts.
- Trade-off: a builder near its account's limit keeps spending on its own model instead of stepping down. Token Pacing's watch at 70 percent of each Codex account covers that.

## Decision-point inventory

- Select a live, bound Codex session for sampling.
- Read and compare its observed model, then report novel mismatched pairs for that session.
- Serve the cached model on the running session’s status row.

## 1. Over-block

The observation cannot refuse input, affect admission, restart a session, or alter the launch record. An absent binding, unavailable rollout, or tail without model evidence yields unknown.

## 2. Under-block

A switch is detectable once Codex writes model evidence. If a later tail contains no such record within 256 KiB, the observation returns to unknown. The usual cause in the report is an explanation and also allows for intentional model changes.

## 3. Level-of-abstraction fit

The existing SessionManager tick already confirms local session liveness. The check reuses that decision and the tmux session’s own Codex home and known rollout ID. The bounded archive resolver is shared with the resume path. Each tick samples at most one eligible session, choosing the least recently checked and waiting at least a minute between samples of the same rollout. Status requests read the observation in memory.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

The observation is advisory. Any restart still follows the existing session controls.

## 5. Interactions

The existing reporter handles delivery and its notification settings still apply. Session-and-pair deduplication is process-local. Ending the session discards its observation, and a server restart may report an ongoing mismatch again. Profile preview keeps the launch resolver’s fallback notices available for the launch path.

## 6. External surfaces

Authenticated GET /sessions includes runningModel on running Codex rows. The value is the most recent sampled model or null when unknown. The existing model field records the launch model. Only model identifiers enter the observation and report. They carry no rollout paths or transcript text.

## 7. Multi-machine posture

Each server probes sessions through its local tmux and reads the rollout from the Codex home for that pane. A pooled session listing carries the runningModel supplied by the machine that answered for that session. Unavailable peers supply no observation.

## 8. Rollback cost

Revert the change to remove the sampling and status field. The observation cache holds no durable state, so rollback requires no migration. Existing degradation records follow the reporter’s normal retention.

## Conclusion

A model switch can now explain why a running Codex session behaves differently from what its launch record indicates.

**Screen fixes after run-618 (2026-12-11, both mechanical, no behaviour change beyond argument order):**
- The engine-name ratchet (no new framework-id string literals outside the adapters) grew by 5. The new code compared against the literal 'codex-cli' in SessionManager, CodexRunningModel (twice), AgentServer and routes. All five now use the existing CODEX_CLI_FRAMEWORK constant from frameworkFacts.ts, so the count is unchanged from main.
- The headless launch placed the new setting before the sandbox selection, so an existing test that expects the first -c to be the workspace-write network override failed. The setting now goes after the sandbox, network and thinking overrides, just before '-m <model> <prompt>', so it still precedes the positional prompt. The golden launch table is updated to match.

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context), 2026-12-11 22:44 PT, on the combined change (running-model check plus the launch setting). Verdict: CONCUR.
- Bounded: at most one session per monitor tick, 60 s apart per session, a 256 KiB tail read, and a failure cannot stop monitoring.
- No false reports: unknown, missing or model-less rollouts and fresh sessions report nothing, subagent rollouts are separate files, and a launch-time escalation lands in the session record.
- The right file: the session's own thread id within its own Codex home.
- Bounded dedupe memory, dropped when the session stops.
- The launch setting sits before the positional prompt in both modes.
Its first nit is fixed: when only the topic profile differs (the session still runs its launch model), the report now names the profile change as the cause instead of a usage-limit switch, and unit assertions pin both wordings. Left as they are:
- a resume that keeps the thread id under a new Codex home could leave runningModel stale until no model is found;
- prune() has no direct test;
- a fresh session re-reads tmux every 60 s until its first turn.
