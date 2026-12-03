# Side-Effects Review — expired login reads as auth-expired, and says so once

**Version / slug:** `llm-auth-expired-label`
**Date:** `2026-11-29`
**Author:** `Echo (Engine Feature Optimization session, M5)`
**Second-pass reviewer:** `independent reviewer subagent (see below)`

## Summary of the change

Tier 1 (small, reversible; CMT-110, Chief of Staff 0e73226f / f9acb3c2). Files: `src/core/llmErrorClass.ts` (new `auth-expired` class; the command line a failed execFile call repeats after "Command failed:" is never read, so neither the prompt nor `--max-turns 1` / `--output-format json` picks a label), `src/core/claudeChildAuth.ts` (new `expired` verdict for "Failed to authenticate ... time limit ... cannot be renewed"; any other wording reads exactly as before; call-outcome signal gains a `{ configHome, source }` context, a `signed-out` outcome and `addClaudeCallOutcomeListener`), `src/core/ClaudeCliIntelligenceProvider.ts` (passes the login each call used; its error message keeps the exit code and signal but no longer the command line, and carries the CLI's own `error_max_turns` result when that is the cause), `src/core/ClaudeKeyHealth.ts` (accepts the wider outcome type; ignores `signed-out` and `expired`, so a key agent asks for no new probe), `src/core/claudeKeyProbe.ts` and `src/core/freshLoginProbe.ts` (read `expired` exactly as before), new `src/monitoring/InternalCallLoginHealth.ts`, wiring in `src/commands/server.ts`, and tests. Size: about 9 source and test files, about 300 lines, most of it tests. Effort: no spec rounds (Tier 1); one review round, which found a real bug (below) and changed the design in four places.

## Decision-point inventory

- `classifyLlmError` (`src/core/llmErrorClass.ts`) — modify — the label is a signal; PromptGate uses it only to pick a 1-minute or 5-minute re-check backoff. `auth-expired` is not in PromptGate's transient set, so it gets the longer backoff, the right choice for a login a person must fix.
- `classifyClaudeAuthFailure` (`src/core/claudeChildAuth.ts`) — modify — a new verdict. Its consumers that decide something (`interpretProbe`, `freshLoginProbe`) explicitly keep the old reading for `expired`.
- `InternalCallLoginHealth` — add — a notify-only monitor. No block, retry, swap or login change.

---

## 1. Over-block

No block/allow surface — over-block not applicable. The nearest analogue is a false notice. A call whose result text happens to start with "Failed to authenticate" and mention "expired" would open one episode, and the next good call closes it. A one-off notice, never repeated per call.

---

## 2. Under-block

- A login that fails with wording the reader does not know (a future CLI phrasing) still produces no verdict, so no notice; the label falls to `cli-exit` rather than the old misleading `max-turns` (the echoed command, which carries `--output-format json`, is no longer read, so it cannot fall to `parse` either). The CLI wording is pinned in a test with the real 2.1.332 output, so a change shows up as a test update, not silently.
- Timeouts are not auth failures and do not notify here. The stop gate's 2-second deadline makes timeouts routine on ordinary agents; making those visible on a rate, and making them rare, is CMT-115 (findings Tue 1 Dec, PR Thu 3 Dec). <!-- tracked: CMT-115 -->
- Codex, Gemini and other providers keep their own sign-in paths. Their error messages benefit from the classifier ignoring the echoed command, but only up to the first line break: a multi-line prompt in their echo can still reach the classifier. The Claude provider, the case that mattered, no longer echoes the command at all.
- `signed-out` and `source: 'pool-poller'` have no emitter yet. They are the agreed entry point for the subscription pool's login spec (Subscription Management, 464af7f7), which will call them.

---

## 3. Level-of-abstraction fit

Right layer. The verdict is read where the CLI's stdout is (the provider), the label where every failure is classified (one shared function), and the notice goes through `DegradationReporter`, the existing route to the operator's attention and health. No parallel alert path: Subscription Management's coming spec raises its signed-out state through this same listener (agreed 464af7f7 / 0941b70a).

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.
- [x] No — this change has no block/allow surface.

The classifier and verdict are signals. The monitor only reports. The two places that act on a verdict (key health and fresh-login probes) are deliberately unchanged for `expired`.

---

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The verdict reads a fixed CLI result string (enumerable), and the monitor's once-per-episode rule is a notification bound, not a judgment.

---

## 5. Interactions

- `ClaudeKeyHealth` keeps the single "set" listener slot; the new monitor is an added listener, so neither replaces the other. A throwing listener cannot break the call or the other listener (tested).
- The monitor returns early when a configured key exists, so a key agent never gets two notices for one failure.
- PromptGate's own `PromptGate.llmDetect` degradation still reports per class every interval; with the new label its reason reads `class: auth-expired` instead of `class: max-turns`. The new `InternalCallLogin` report is the one that names the cause and the login.
- Existing stored metrics rows labelled `max-turns` stay as they are; new rows use the right label. A timeout now reads `timeout` where execFile reports SIGTERM, since the provider keeps the signal.
- The key probe (`interpretProbe`) and the fresh-login probe read `expired` as before (no verdict), and every other output exactly as before, so no key state, key notice or pool account changes because of this change. On a key agent an `expired` outcome no longer asks `ClaudeKeyHealth` for a probe (it would read inconclusive). `isLlmErrorClass` accepts the new value, so stored `auth-expired` rows are not clamped to `other`.

---

## 6. External surfaces

- A new degradation feature name, `InternalCallLogin`, visible in the health summary and wherever degradations reach the operator. Its text names the machine (host name) and the login home path, never CLI text, a token or a prompt (tested).
- The metrics label set gains `auth-expired`; dashboards that list classes show it.
- `reportClaudeCallOutcome` gains an optional second argument; existing one-argument callers still compile and behave the same.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**Machine-local by design.** Each machine's server runs its own internal checks on its own login, and that login can expire on one machine while working on another (the 2026-11-29 case). The episode state is in memory and per machine, and the notice names the machine, so a pool of five machines with one broken login produces one notice that says which. No durable state, so nothing strands on a topic transfer, and no URLs. One-voice: each machine speaks only about its own login, so there is no duplicate across machines for the same fault.

**Status surfaces:** no new route. The degradation shows up in this machine's `/health` degradation summary, which is already machine-scoped.

---

## 8. Rollback cost

Pure code change — revert and ship a patch. No persistent state, no migration, no config. During the rollback window, the label goes back to `max-turns` and the notice stops; nothing else changes.

---

## Conclusion

Clear to ship once the second pass concurs. Review-driven design changes: (1) the echoed command is dropped in the provider and ignored in the classifier, after the reviewer showed a test of mine would fail: `--output-format json` in the echo made the bare failure read `parse`; (2) other "Failed to authenticate" wording keeps its old reading, so the key and fresh-login probes and the key notice behave exactly as before; (3) `ClaudeKeyHealth` asks for no probe on `expired`; (4) an hourly floor per login so an unreliable login cannot flap notices, and the default login is one episode however it is named. Whether an expired pool login should read refused is left to the subscription pool's own spec.

---

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent (Claude Sonnet 5.5, fresh context, read-only), two rounds on the exact worktree tree, 2026-11-29
**Independent read of the artifact: concur**

Round 1 raised a concern. A new test would fail: `--output-format json` in the echoed command made a bare failure read `parse`, and the artifact's cli-exit claim was wrong for the same reason. It also found that other "Failed to authenticate" wording moved the key and fresh-login probes, that the monitor could flap on an unreliable login, that the default home counted twice when named, and that a real turn limit lost its label. All five were fixed (see Conclusion). Round 2: concur, with no blocking issues. It confirmed no consumer in `src/` or `tests/` matches on the Claude command text, and that timeouts improve (SIGTERM is now kept, so they read `timeout`). One minor gap was noted and accepted: for a non-Claude provider that still echoes its command, the classifier's strip stops at the first line break or " — ", so the tail of a prompt can still reach the label. It is a label only, and the Claude provider, the case that mattered, echoes nothing.

---

## Evidence pointers

- Live reproduction 2026-11-29 13:50 PT on the M5: server environment, `claude -p ... --max-turns 1 --output-format json --setting-sources user` → exit 1, `is_error: true`, `api_error_status: null`, result "Failed to authenticate: this login reached its time limit and cannot be renewed ...". Same call with a working pool login → `OK`.
- M5 `/health` at 13:47 PT: PromptGate 786/786 errors (`max-turns` 756), UnjustifiedStopGate 138/138 (`max-turns` 137).

---

## Class-Closure Declaration (display-only mirror)

Self-triggered controller (`unbounded-self-action`, notify): `InternalCallLoginHealth` fires a notice on its own. Convergence: the control-loop edge is "a failed call on login home H with no open episode for H". Steady-state bound: at most one notice per login home per hour whatever the login does (an unreliable login that flips between working and failing reports once an hour at most), plus one per 24 hours while an episode stays open, with at most 64 tracked homes. A config home that is the default login counts as the default, so one login is one episode. The settling brake is the episode plus the hourly floor: further failures only count, and only a good call followed by a failure at least an hour after the last notice, or the day boundary, re-arms a notice. Ratchet: `tests/unit/self-action-convergence.test.ts`; behaviour pinned in `tests/unit/InternalCallLoginHealth.test.ts`.
