# Side-effects review — Freeze diagnosis, newest-renewal merges, and bounded spawns (CMT-079)

**Author:** Echo
**Spec:** docs/specs/lease-git-off-event-loop.md (converged and approved, commit 64636c5c0)
**Tier:** 2. 13 spec review rounds over two cycles (see the convergence report). Change size: one new module, seven source files, four test files, about 450 lines.

## Summary

Three independent fixes, all found while working on the 2026-11-29 Studio freeze:

1. **Freeze diagnosis** (`src/core/BlockingIntervalLog.ts`). It records completed synchronous git calls (in `SafeGitExecutor.execSync` and `readSync`) and tmux calls (in `withSyncOp`). On a timer drift, `SleepWakeDetector` logs how much of the gap overlapped them and which callers they were. It is dev-gated by `monitoring.blockingDiagnosis` and read at boot, server process only. Signal only.
2. **Newest-renewal merges** (`mergeLease` in `src/core/mergeRegistry.ts`). One total order over lease records: epoch, holder, nonce, signature. Within one holder at one epoch, the latest re-sign (higher nonce) wins. Before this change the larger signature won, which could keep a long planned-restart window the coordinator had shortened, or a lease its own tombstone had superseded.
3. **Bounded spawns** (`SessionManager.runBoundedNewSession`). The four `tmux new-session` calls get a 10 s client wait and a 5 s identity lookup, both SIGKILL-enforced. The session's own `INSTAR_SESSION_ID` decides whether a slow create succeeded. Anything else throws "tmux session creation unconfirmed after 10 s". There is no late kill.

The claim-over-renewal fix is a live safety bug found by the review. It moved to its own PR (CMT-088, due 2026-12-03). The async lease write moved to CMT-083 (dedicated lease ref, draft due 2026-12-04).

## 1. Over-block

- **Diagnosis:** blocks nothing; it only logs.
- **Merge:** nothing is rejected. A same-holder, same-epoch conflict now keeps the higher-nonce record. A deliberately shortened window or a tombstone therefore wins over the longer record it replaced, which is the intent.
- **Spawn:**
  - A legitimate session that takes more than 10 s to create, and whose identity lookup fails or also exceeds 5 s, is reported as unconfirmed. The caller's existing failure handling runs, and the late session is left to today's duplicate-session handling.
  - Before this change the thread waited without bound in that case, and on 2026-11-29 the supervisor restarted a server after a 44 s freeze. A 15 s bounded wait is the better trade.
  - A slow create whose lookup confirms this attempt's id still succeeds.

## 2. Under-block

- **Diagnosis:**
  - It does not name synchronous work outside instrumented subprocess calls. Low coverage is logged as "unattributed (CPU starvation, suspend, or synchronous work outside subprocess calls)".
  - A local git or tmux call that never returns leaves no start line; only network git logs one.
  - It does not change the sleep/stall verdict. That needs operating-system suspend evidence and is deferred (spec §6).
- **Diagnosis naming:** the other tmux calls through `withSyncOp` in SessionManager (about 50) are still unlabeled. They record as `other:withSyncOp`: counted once and labelled truthfully, so the covered fraction and the "unattributed" flag are correct, but not yet named by caller. Labelling them is tracked as CMT-091 (due 2026-12-08). <!-- tracked: CMT-091 -->

  > **CMT-091** — "I will pass a tmux.<verb> label to each remaining withSyncOp tmux call in SessionManager, so they record as tmux under their own names instead of other:withSyncOp."
- **Merge:** `mergeLease` still does not verify signatures. That is the same exposure as today's forged higher epoch.
- **Spawn:** a tmux server that hangs on every call still costs 15 s per spawn.

## 3. Level-of-abstraction fit

- **Diagnosis:** it records at the two existing chokepoints (`SafeGitExecutor` and `withSyncOp`) and reads in the one existing detector. No parallel detector is added.
- **Merge:** the fix is in the single merge function both sides use.
- **Spawn:** one helper serves all four call sites, which stay inside their existing `withSyncOp` and `try` blocks.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md.

- **The diagnosis is a pure signal.** It holds no authority. The detector's verdict, wake recovery, the in-flight marker, its mirror and the supervisor are unchanged. A unit test runs the detector with the log on and off on the same inputs and asserts the same verdict.
- **The merge order is a deterministic invariant on signed data.** That category is exempt in the doc, and it has no LLM authority.
- **The spawn bound** is a resource bound. It adds no new decision: success is the attempt's own id; otherwise the existing failure path runs.

## 5. Interactions

- **Diagnosis:**
  - `withSyncOp` now also records into the log, at its OUTERMOST depth only, so a nested funnel is never counted twice. It takes an optional label: a `tmux.*` label is recorded as a tmux call. An unlabeled funnel (`ps`, `security`, `npm ci` and others) is recorded as kind `other`, never misnamed tmux. The marker's own enter, leave and mirror logic is unchanged.
  - The bounded spawn records `tmux.new-session` and `tmux.lookup`. The four call sites no longer add their own outer `withSyncOp`, because the helper funnels each call itself. A unit test asserts that one bounded spawn adds exactly one entry.
  - The one Local Verify `rev-parse` wrapped in `withSyncOp` still counts once under git-local and once under `other`. That is a small double count in a diagnostic, and the second-pass review accepted it.
  - The record calls cannot throw into the git or tmux path: `blockingStart` and `blockingEnd` catch internally.
  - The lease and registry-sync wiring in `server.ts` wraps their GitSync calls in `withBlockingLabel`. That is a no-op when the log is off.
- **Stage-B certified set:** `src/core/BlockingIntervalLog.ts` is listed as excluded in `src/data/stageBCertifiedSet.ts`, with its reason. It is reached through `InFlightSyncOpMarker` and `SafeGitExecutor`, which are themselves excluded as cross-cutting utilities. It is signal-only and carries no delivery logic.
- **Merge:** `GitSync.resolveRegistryConflict` is the only caller. Coordinator-level same-epoch ties (the contested-win path) are separate and unchanged.
- **Spawn:**
  - The lint for blocking subprocess calls (`lint-sync-subprocess-chokepoint`) passes. The helper's calls are funneled through `withSyncOp`.
  - Callers keep their existing `withSyncOp` wrapper. Nested depth is a counter, so that is safe.

## 6. External surfaces

- **New log lines** (dev agents only until graduation):
  - `[blocking] start …` and `[blocking] end …` for synchronous network git calls;
  - local git calls over 2 s;
  - one `[blocking] gap diagnosis …` line per drift.
- **Feature evidence:** `featureId: monitoring.blockingDiagnosis`, with kind `fired` or `error`.
- **New spawn error text and log line** for unconfirmed creates.
- **No route, schema, persisted state or user-facing message changes.**

## 7. Multi-machine posture

- **Lease and registry:** unified, unchanged. The merge change resolves conflicts the same way on every upgraded machine.
- **Mixed pool:** an un-upgraded machine can still republish an older same-holder re-sign until it updates. That is stated in the spec and is today's behaviour.
- **Diagnosis:** process-internal, not a surface. Its lines land in each machine's server log, which Post-Mortem reads across the pool through the signed pool read (proxied-on-read in effect).
- **Spawn:** machine-local by nature. It concerns the local tmux server.

## 8. Rollback cost

- A release revert. No durable state is written.
- The diagnosis can also be switched off through its dev gate, at the next restart.

## Evidence

- `npx tsc --noEmit -p .` clean (M5, through the heavy-work wrapper).
- Unit runs (M5, wrapper), whole files:
  - `bounded-new-session`, `blocking-interval-log`, `SleepWakeDetector-blocking-diagnosis`, `mergeRegistry`, `SleepWakeDetector-inflight-marker`: 40 tests, all passing after one test-hook fix;
  - `SleepWakeDetector`, `SleepWakeDetector-cpu-block`: passing;
  - `feature-ladders-coverage`, `lint-dev-agent-dark-gate`, `tmux-resilience-config-devgate`, `InFlightSyncOpMarker`, `SafeGitExecutor`: 103 tests passing.
- `node scripts/lint-sync-subprocess-chokepoint.js`: clean.
- After the second-pass fix: `tsc` clean. `bounded-new-session`, `InFlightSyncOpMarker`, `blocking-interval-log`, `SleepWakeDetector-blocking-diagnosis` and `SleepWakeDetector-inflight-marker` pass (55 tests).

## Second-pass review

Required, because the change touches session spawn. An independent reviewer subagent read the staged diff, the spec and this artifact.

- **Round 1:** concern raised. Each bounded spawn was counted twice (the site's `withSyncOp` plus the helper's), and every `withSyncOp` call, including `npm ci` and `ps`, was recorded as an unnamed "tmux:withSyncOp". That inflated the covered fraction and could hide the "unattributed" flag.
- **Fixed:**
  - recording happens at the outermost depth only;
  - calls carry labels (`tmux.new-session`, `tmux.lookup`), and unlabeled funnels are recorded as kind `other`;
  - the outer wrappers at the four sites are removed;
  - the record calls catch internally;
  - a test asserts one spawn adds exactly one entry.
- **Round 2:** concur. The reviewer confirmed:
  - there is no double count;
  - nothing tmux-related is mislabeled;
  - the marker is unchanged;
  - recording cannot reach the call path.

  One follow-up remains: labelling the remaining tmux funnels. That is now in Q2 and tracked as CMT-091.

**Reviewer:** independent second-pass subagent (Claude Opus 5.5, fresh context). Concur with the review.
